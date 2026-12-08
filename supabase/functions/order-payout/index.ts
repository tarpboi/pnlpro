// POST { order_id, action: 'accept' | 'release' | 'refund' }
//   accept  - the buyer confirms delivery; the expert's share is transferred.
//   release - an admin pays the expert out without the buyer's confirmation.
//   refund  - an admin refunds the buyer (only before the payout).
import { admin, caller, cors, isAdmin, json, stripe } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
  try {
    const user = await caller(req);
    if (!user) return json(req, { error: 'Please sign in first.' }, 401);
    const { order_id, action } = await req.json();
    const { data: o } = await admin.from('orders').select('*').eq('id', order_id).single();
    if (!o) return json(req, { error: 'Order not found.' }, 404);
    const adminUser = await isAdmin(user.id);

    if (action === 'refund') {
      if (!adminUser) return json(req, { error: 'Admins only.' }, 403);
      if (!['paid', 'in_progress', 'delivered'].includes(o.status)) return json(req, { error: `Cannot refund a ${o.status} order.` }, 409);
      if (o.stripe_transfer_id) return json(req, { error: 'The expert was already paid; reverse the transfer in Stripe first.' }, 409);
      // Claim the order first so a payout cannot run at the same time.
      const { data: claimed } = await admin.from('orders').update({ status: 'refunded' }).eq('id', o.id).in('status', ['paid', 'in_progress', 'delivered']).select('id');
      if (!claimed?.length) return json(req, { error: 'This order changed meanwhile. Reload the page.' }, 409);
      try {
        await stripe.refunds.create({ payment_intent: o.stripe_payment_intent }, { idempotencyKey: `refund-${o.id}` });
      } catch (e) {
        await admin.from('orders').update({ status: o.status }).eq('id', o.id); // undo the claim
        throw e;
      }
      return json(req, { status: 'refunded' });
    }

    if (action === 'accept') {
      if (o.buyer_id !== user.id) return json(req, { error: 'Only the buyer can accept delivery.' }, 403);
      if (o.status !== 'delivered') return json(req, { error: 'The expert has not marked this order delivered yet.' }, 409);
    } else if (action === 'release') {
      if (!adminUser) return json(req, { error: 'Admins only.' }, 403);
      if (!['paid', 'in_progress', 'delivered'].includes(o.status)) return json(req, { error: `Cannot release a ${o.status} order.` }, 409);
    } else {
      return json(req, { error: 'Unknown action.' }, 400);
    }

    const { data: ex } = await admin.from('experts').select('stripe_account_id').eq('user_id', o.expert_id).single();
    if (!ex?.stripe_account_id) return json(req, { error: 'The expert has no payout account.' }, 409);
    // Claim the order first so a refund (or a second click) cannot run at the same time.
    const from = action === 'accept' ? ['delivered'] : ['paid', 'in_progress', 'delivered'];
    const { data: claimed } = await admin
      .from('orders')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('id', o.id)
      .in('status', from)
      .select('id');
    if (!claimed?.length) return json(req, { error: 'This order changed meanwhile. Reload the page.' }, 409);
    let transfer;
    try {
      transfer = await stripe.transfers.create(
      {
        amount: o.amount_cents - o.fee_cents,
        currency: o.currency,
        destination: ex.stripe_account_id,
        transfer_group: o.id,
        ...(o.stripe_charge_id ? { source_transaction: o.stripe_charge_id } : {}),
        metadata: { order_id: o.id },
      },
      { idempotencyKey: `payout-${o.id}` },
      );
    } catch (e) {
      await admin.from('orders').update({ status: o.status, completed_at: null }).eq('id', o.id); // undo the claim
      throw e;
    }
    await admin.from('orders').update({ stripe_transfer_id: transfer.id }).eq('id', o.id);
    return json(req, { status: 'completed' });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'Could not complete this action right now.' }, 500);
  }
});
