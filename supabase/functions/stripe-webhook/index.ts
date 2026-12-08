// Stripe -> pnlpro.fit events. Deploy with --no-verify-jwt (Stripe has no
// Supabase token); every event is authenticated by its Stripe signature.
import Stripe from 'npm:stripe@17.4.0';
import { admin, stripe } from '../_shared/common.ts';

const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
const crypto = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const sig = req.headers.get('stripe-signature');
  if (!sig) return new Response('missing signature', { status: 400 });
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), sig, secret, undefined, crypto);
  } catch {
    return new Response('bad signature', { status: 400 });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const s = event.data.object as Stripe.Checkout.Session;
        const orderId = s.metadata?.order_id;
        if (orderId && s.payment_status === 'paid') {
          const pi = typeof s.payment_intent === 'string' ? await stripe.paymentIntents.retrieve(s.payment_intent) : s.payment_intent;
          await admin
            .from('orders')
            .update({
              status: 'paid', paid_at: new Date().toISOString(), stripe_payment_intent: pi?.id ?? null,
              stripe_charge_id: typeof pi?.latest_charge === 'string' ? pi.latest_charge : pi?.latest_charge?.id ?? null,
            })
            .eq('id', orderId)
            .eq('status', 'pending');
        }
        break;
      }
      case 'checkout.session.expired': {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.metadata?.order_id) await admin.from('orders').update({ status: 'cancelled' }).eq('id', s.metadata.order_id).eq('status', 'pending');
        break;
      }
      case 'charge.refunded': {
        const c = event.data.object as Stripe.Charge;
        if (c.refunded) await admin.from('orders').update({ status: 'refunded' }).eq('stripe_charge_id', c.id);
        break;
      }
      case 'account.updated': {
        const a = event.data.object as Stripe.Account;
        await admin.from('experts').update({ payouts_enabled: !!(a.details_submitted && a.payouts_enabled) }).eq('stripe_account_id', a.id);
        break;
      }
    }
  } catch (e) {
    console.error(event.type, e);
    return new Response('handler error', { status: 500 }); // Stripe retries
  }
  return new Response('ok');
});
