// POST {} -> { url } for an expert to set up (or finish) Stripe payouts,
// or POST { refresh: true } -> { payouts_enabled } to re-check status.
import { admin, caller, cors, json, SITE_URL, stripe } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
  try {
    const user = await caller(req);
    if (!user) return json(req, { error: 'Please sign in first.' }, 401);
    const { data: ex } = await admin.from('experts').select('user_id, stripe_account_id').eq('user_id', user.id).single();
    if (!ex) return json(req, { error: 'Only approved experts can set up payouts.' }, 403);
    const body = await req.json().catch(() => ({}));

    let account = ex.stripe_account_id as string | null;
    if (body?.refresh) {
      if (!account) return json(req, { payouts_enabled: false });
      const a = await stripe.accounts.retrieve(account);
      const ok = !!(a.details_submitted && a.payouts_enabled);
      await admin.from('experts').update({ payouts_enabled: ok }).eq('user_id', user.id);
      return json(req, { payouts_enabled: ok });
    }

    if (!account) {
      const a = await stripe.accounts.create({
        type: 'express',
        email: user.email,
        capabilities: { transfers: { requested: true } },
        metadata: { user_id: user.id },
      });
      account = a.id;
      await admin.from('experts').update({ stripe_account_id: account }).eq('user_id', user.id);
    }
    const link = await stripe.accountLinks.create({
      account,
      type: 'account_onboarding',
      refresh_url: `${SITE_URL}/app/#/sell?payouts=retry`,
      return_url: `${SITE_URL}/app/#/sell?payouts=done`,
    });
    return json(req, { url: link.url });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'Payout setup is unavailable right now.' }, 500);
  }
});
