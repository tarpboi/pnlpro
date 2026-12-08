-- pnlpro.fit, phase 3 security self-test (listings, orders, messages).
-- Paste into Supabase SQL Editor and click Run, after 20261208000400_listings_orders.sql.
-- It creates three throwaway users (an expert, a buyer, an outsider) and one
-- paid order, runs the checks, deletes everything again, and prints PASS/FAIL.
-- (Payments themselves happen on-chain; this checks who may do what in the database.)

delete from public.orders where buyer_id in ('e5e5e5e5-0000-4000-8000-000000000005', 'f6f6f6f6-0000-4000-8000-000000000006');
delete from auth.users where email in ('rls-test-ex@example.invalid', 'rls-test-buy@example.invalid', 'rls-test-out@example.invalid');

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('a7a7a7a7-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'rls-test-ex@example.invalid', '{}', '{"full_name":"Rls Test Expert"}', now(), now()),
  ('e5e5e5e5-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'rls-test-buy@example.invalid', '{}', '{}', now(), now()),
  ('f6f6f6f6-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'rls-test-out@example.invalid', '{}', '{}', now(), now());
update public.profiles set role = 'expert' where id = 'a7a7a7a7-0000-4000-8000-000000000007';
insert into public.experts (user_id, slug, headline, bio, markets, offerings, years_experience)
values ('a7a7a7a7-0000-4000-8000-000000000007', 'rls-test-expert', 'Systematic crypto bot builder', repeat('I build trading bots. ', 8),
        array['crypto'], array['build'], 5);

-- What an Edge Function would create after a successful checkout.
insert into public.orders (id, buyer_id, expert_id, kind, title, amount_cents, fee_cents, currency, status, paid_at)
values ('b8b8b8b8-0000-4000-8000-000000000008', 'e5e5e5e5-0000-4000-8000-000000000005', 'a7a7a7a7-0000-4000-8000-000000000007',
        'build', 'Test build order', 10000, 1500, 'usd', 'paid', now());

drop table if exists pg_temp.rls_results;
create temp table rls_results (n int, test text, result text);
grant insert, select on rls_results to authenticated, anon;

-- ---------- as the EXPERT ----------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"a7a7a7a7-0000-4000-8000-000000000007","role":"authenticated"}', false);

do $$
declare k int;
begin
  -- 1 expert can publish a listing
  begin
    insert into public.listings (kind, title, summary, body, price_cents, delivery_days, status)
    values ('build', 'RLS test published listing', 'A listing used only by the security self-test.', repeat('Details of the build. ', 5), 25000, 7, 'published');
    insert into public.listings (kind, title, summary, body, price_cents, status)
    values ('course', 'RLS test draft listing', 'A draft listing used only by the security self-test.', repeat('Details of the course. ', 5), 5000, 'draft');
    insert into rls_results values (1, 'Expert can create listings', 'PASS');
  exception when others then
    insert into rls_results values (1, 'Expert can create listings: ' || sqlerrm, 'FAIL');
  end;

  -- 2 expert cannot create a listing for someone else
  begin
    insert into public.listings (expert_id, kind, title, summary, body, price_cents)
    values ('e5e5e5e5-0000-4000-8000-000000000005', 'build', 'Listing for another user', repeat('x', 30), repeat('x', 60), 5000);
    insert into rls_results values (2, 'Expert cannot create listings for another user', 'FAIL');
  exception when others then
    insert into rls_results values (2, 'Expert cannot create listings for another user', 'PASS');
  end;

  -- 3 expert can set a valid payout wallet, but not a malformed one
  begin
    update public.experts set payout_wallet = '0x00000000000000000000000000000000000000aa' where user_id = auth.uid();
    begin
      update public.experts set payout_wallet = 'not-a-wallet' where user_id = auth.uid();
      insert into rls_results values (3, 'Expert payout wallet must be a valid address', 'FAIL');
    exception when others then
      insert into rls_results values (3, 'Expert payout wallet must be a valid address', 'PASS');
    end;
  exception when others then
    insert into rls_results values (3, 'Expert can set a payout wallet: ' || sqlerrm, 'FAIL');
  end;

  -- 4 expert cannot complete (pay out) an order themselves
  begin
    perform public.expert_update_order('b8b8b8b8-0000-4000-8000-000000000008', 'completed');
    insert into rls_results values (4, 'Expert cannot mark an order completed', 'FAIL');
  exception when others then
    insert into rls_results values (4, 'Expert cannot mark an order completed', 'PASS');
  end;

  -- 5 expert can deliver
  begin
    perform public.expert_update_order('b8b8b8b8-0000-4000-8000-000000000008', 'delivered');
    insert into rls_results values (5, 'Expert can mark their order delivered', 'PASS');
  exception when others then
    insert into rls_results values (5, 'Expert can mark their order delivered: ' || sqlerrm, 'FAIL');
  end;

  -- 20 expert cannot buy their own listing
  begin
    perform public.create_order((select id from public.listings where title = 'RLS test published listing'), null);
    insert into rls_results values (20, 'Experts cannot buy their own listing', 'FAIL');
  exception when others then
    insert into rls_results values (20, 'Experts cannot buy their own listing', 'PASS');
  end;
end $$;

-- ---------- as the BUYER ----------
select set_config('request.jwt.claims', '{"sub":"e5e5e5e5-0000-4000-8000-000000000005","role":"authenticated"}', false);

do $$
declare k int;
begin
  -- 6 buyer cannot create orders directly (only checkout can)
  begin
    insert into public.orders (buyer_id, expert_id, kind, title, amount_cents, fee_cents, currency, status)
    values (auth.uid(), 'a7a7a7a7-0000-4000-8000-000000000007', 'build', 'Free order', 100, 0, 'usd', 'paid');
    insert into rls_results values (6, 'Buyer cannot create a paid order directly', 'FAIL');
  exception when others then
    insert into rls_results values (6, 'Buyer cannot create a paid order directly', 'PASS');
  end;

  -- 7 buyer cannot change an order's status
  begin
    update public.orders set status = 'refunded' where id = 'b8b8b8b8-0000-4000-8000-000000000008';
    get diagnostics k = row_count;
    insert into rls_results values (7, 'Buyer cannot change an order status', case when k = 0 then 'PASS' else 'FAIL' end);
  exception when others then
    insert into rls_results values (7, 'Buyer cannot change an order status', 'PASS');
  end;

  -- 8 buyer can read the order and write a message
  begin
    select count(*) into k from public.orders where id = 'b8b8b8b8-0000-4000-8000-000000000008';
    insert into public.order_messages (order_id, body) values ('b8b8b8b8-0000-4000-8000-000000000008', 'Thanks, looks good!');
    insert into rls_results values (8, 'Buyer can read the order and message the expert', case when k = 1 then 'PASS' else 'FAIL' end);
  exception when others then
    insert into rls_results values (8, 'Buyer can read the order and message the expert: ' || sqlerrm, 'FAIL');
  end;

  -- 17 buyer can start an order; the price and wallet come from the listing, not the buyer
  declare r record;
  begin
    select * into r from public.create_order((select id from public.listings where title = 'RLS test published listing'), 'Please build X');
    insert into rls_results values (17, 'Buyer can start an order at the listed price',
      case when r.amount_units = 250000000 and r.seller_wallet = '0x00000000000000000000000000000000000000aa' then 'PASS' else 'FAIL' end);
    select count(*) into k from public.orders where buyer_id = auth.uid() and status = 'pending';
    perform public.create_order((select id from public.listings where title = 'RLS test published listing'), null);
    insert into rls_results values (18, 'Starting the same order twice re-uses it',
      case when k = 1 and (select count(*) from public.orders where buyer_id = auth.uid() and status = 'pending') = 1 then 'PASS' else 'FAIL' end);
  exception when others then
    insert into rls_results values (17, 'Buyer can start an order: ' || sqlerrm, 'FAIL');
  end;

  -- 19 buyer cannot buy a draft listing
  begin
    perform public.create_order((select id from public.listings where title = 'RLS test draft listing' limit 1), null);
    insert into rls_results values (19, 'Draft listings cannot be bought', 'FAIL');
  exception when others then
    insert into rls_results values (19, 'Draft listings cannot be bought', 'PASS');
  end;

  -- 9 buyer cannot create listings (not an expert)
  begin
    insert into public.listings (kind, title, summary, body, price_cents)
    values ('build', 'Member listing attempt', repeat('x', 30), repeat('x', 60), 5000);
    insert into rls_results values (9, 'Non-experts cannot create listings', 'FAIL');
  exception when others then
    insert into rls_results values (9, 'Non-experts cannot create listings', 'PASS');
  end;
end $$;

-- ---------- as an OUTSIDER (another signed-in member) ----------
select set_config('request.jwt.claims', '{"sub":"f6f6f6f6-0000-4000-8000-000000000006","role":"authenticated"}', false);

do $$
declare k int;
begin
  select count(*) into k from public.orders;
  insert into rls_results values (10, 'Outsider cannot see other people''s orders', case when k = 0 then 'PASS' else 'FAIL' end);
  select count(*) into k from public.order_messages;
  insert into rls_results values (11, 'Outsider cannot read order messages', case when k = 0 then 'PASS' else 'FAIL' end);
  begin
    insert into public.order_messages (order_id, body) values ('b8b8b8b8-0000-4000-8000-000000000008', 'spam');
    insert into rls_results values (12, 'Outsider cannot post into an order thread', 'FAIL');
  exception when others then
    insert into rls_results values (12, 'Outsider cannot post into an order thread', 'PASS');
  end;
  begin
    perform * from public.admin_list_orders();
    insert into rls_results values (13, 'Outsider cannot list all orders', 'FAIL');
  exception when others then
    insert into rls_results values (13, 'Outsider cannot list all orders', 'PASS');
  end;
end $$;

-- ---------- as an ANONYMOUS visitor ----------
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);

do $$
declare k int; d int;
begin
  select count(*) filter (where title = 'RLS test published listing'), count(*) filter (where title = 'RLS test draft listing')
    into k, d from public.get_listings(null, 'rls-test-expert');
  insert into rls_results values (14, 'Visitors see published listings but not drafts', case when k = 1 and d = 0 then 'PASS' else 'FAIL' end);
  begin
    select count(*) into k from public.orders;
    insert into rls_results values (15, 'Visitors cannot read orders', 'FAIL');
  exception when others then
    insert into rls_results values (15, 'Visitors cannot read orders', 'PASS');
  end;
end $$;

-- ---------- suspended listings stay suspended ----------
reset role;
update public.listings set status = 'suspended' where title = 'RLS test published listing';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"a7a7a7a7-0000-4000-8000-000000000007","role":"authenticated"}', false);

do $$
begin
  update public.listings set status = 'published' where title = 'RLS test published listing';
  insert into rls_results values (16, 'Expert cannot republish a suspended listing', 'FAIL');
exception when others then
  insert into rls_results values (16, 'Expert cannot republish a suspended listing', 'PASS');
end $$;

reset role;
select set_config('request.jwt.claims', '', false);
delete from public.orders where buyer_id in ('e5e5e5e5-0000-4000-8000-000000000005', 'f6f6f6f6-0000-4000-8000-000000000006');
delete from auth.users where email in ('rls-test-ex@example.invalid', 'rls-test-buy@example.invalid', 'rls-test-out@example.invalid');

select n as "#", test, result from rls_results order by n;
