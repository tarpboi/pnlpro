// POST { listing_id, requirements? } -> { url }
// Creates a pending order and a Stripe Checkout Session for it. The charge
// lands on the platform account; the expert's share is transferred later
// (order-payout), when the buyer accepts delivery.
import { admin, caller, cors, json, SITE_URL, stripe } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'POST only' }, 405);
  try {
    const user = await caller(req);
    if (!user) return json(req, { error: 'Please sign in first.' }, 401);

    const { listing_id, requirements } = await req.json();
    if (typeof listing_id !== 'string') return json(req, { error: 'listing_id is required' }, 400);
    const brief = typeof requirements === 'string' ? requirements.slice(0, 4000) : null;

    const { data: l } = await admin
      .from('listings')
      .select('id, kind, title, price_cents, status, expert_id, experts!inner(user_id, is_public, payouts_enabled, stripe_account_id)')
      .eq('id', listing_id)
      .single();
    // deno-lint-ignore no-explicit-any
    const ex = (l as any)?.experts;
    if (!l || l.status !== 'published' || !ex?.is_public) return json(req, { error: 'This listing is not available.' }, 404);
    if (l.expert_id === user.id) return json(req, { error: 'You cannot buy your own listing.' }, 400);
    if (l.kind === 'membership') return json(req, { error: 'Memberships open soon.' }, 400);
    if (!ex.payouts_enabled || !ex.stripe_account_id) return json(req, { error: 'This expert has not finished payout setup yet.' }, 409);

    const { data: s } = await admin.from('platform_settings').select('fee_bps, currency').eq('id', 1).single();
    const fee = Math.round((l.price_cents * (s?.fee_bps ?? 1500)) / 10000);
    const currency = s?.currency ?? 'usd';

    const { data: order, error: oErr } = await admin
      .from('orders')
      .insert({
        buyer_id: user.id, expert_id: l.expert_id, listing_id: l.id, kind: l.kind, title: l.title,
        amount_cents: l.price_cents, fee_cents: fee, currency, requirements: brief,
      })
      .select('id')
      .single();
    if (oErr || !order) return json(req, { error: 'Could not create the order.' }, 500);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: user.email,
      client_reference_id: order.id,
      line_items: [{ quantity: 1, price_data: { currency, unit_amount: l.price_cents, product_data: { name: l.title } } }],
      payment_intent_data: { transfer_group: order.id, metadata: { order_id: order.id } },
      metadata: { order_id: order.id },
      success_url: `${SITE_URL}/app/#/orders/${order.id}`,
      cancel_url: `${SITE_URL}/app/#/l/${l.id}`,
    });
    await admin.from('orders').update({ stripe_session_id: session.id }).eq('id', order.id);
    return json(req, { url: session.url });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'Checkout is unavailable right now.' }, 500);
  }
});
