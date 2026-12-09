-- pnlpro.fit, admin dashboard: one read-only summary for the admin overview page.
-- Admins only (checked inside). Safe to re-run.

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.platform_settings%rowtype;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into s from public.platform_settings where id = 1;
  return jsonb_build_object(
    'users',              (select count(*) from public.profiles),
    'users_7d',           (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'admins',             (select count(*) from public.profiles where role = 'admin'),
    'experts',            (select count(*) from public.experts e join public.profiles p on p.id = e.user_id
                            where e.is_public and p.role in ('expert', 'admin')),
    'experts_no_wallet',  (select count(*) from public.experts e join public.profiles p on p.id = e.user_id
                            where e.is_public and p.role in ('expert', 'admin') and e.payout_wallet is null),
    'apps_pending',       (select count(*) from public.expert_applications where status = 'pending'),
    'listings_published', (select count(*) from public.listings where status = 'published'),
    'listings_suspended', (select count(*) from public.listings where status = 'suspended'),
    'orders',             (select coalesce(jsonb_object_agg(st, n), '{}'::jsonb)
                             from (select status::text as st, count(*) as n from public.orders group by status) x),
    'volume_cents',       (select coalesce(sum(amount_cents), 0) from public.orders
                            where status in ('paid', 'in_progress', 'delivered', 'completed')),
    'volume_30d_cents',   (select coalesce(sum(amount_cents), 0) from public.orders
                            where status in ('paid', 'in_progress', 'delivered', 'completed') and paid_at > now() - interval '30 days'),
    -- Money the contract should be holding right now, on the active chain.
    'escrow_units',       (select coalesce(sum(amount_units), 0) from public.orders
                            where status in ('paid', 'in_progress', 'delivered') and chain_id = s.chain_id),
    'escrow_cents',       (select coalesce(sum(amount_cents), 0) from public.orders
                            where status in ('paid', 'in_progress', 'delivered')),
    'fees_cents',         (select coalesce(sum(fee_cents), 0) from public.orders where status = 'completed'),
    'refunded_cents',     (select coalesce(sum(amount_cents), 0) from public.orders where status = 'refunded'),
    'settings',           jsonb_build_object('fee_bps', s.fee_bps, 'currency', s.currency, 'chain_id', s.chain_id),
    -- Paid orders that have sat too long: not delivered after 14 days, or delivered but not accepted after 7.
    'attention',          (select coalesce(jsonb_agg(t order by t.since), '[]'::jsonb) from (
                             select o.id, o.title, o.status::text as status, o.amount_cents,
                                    coalesce(o.delivered_at, o.paid_at) as since
                             from public.orders o
                             where (o.status in ('paid', 'in_progress') and o.paid_at < now() - interval '14 days')
                                or (o.status = 'delivered' and o.delivered_at < now() - interval '7 days')
                             order by coalesce(o.delivered_at, o.paid_at) limit 20) t)
  );
end; $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
