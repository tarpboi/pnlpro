-- pnlpro.fit, phase 1 security self-test.
-- Paste into Supabase SQL Editor and click Run. It:
--   1. creates two throwaway users (rls-test-a / rls-test-b @example.invalid),
--   2. acts as user A (an ordinary member) and tries what a member must not do,
--   3. deletes both test users and prints a PASS/FAIL table.
-- Nothing else in the database is changed.

-- Clean up any leftovers from an earlier run that stopped half-way.
delete from auth.users where email in ('rls-test-a@example.invalid', 'rls-test-b@example.invalid');

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('a1a1a1a1-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-a@example.invalid', '{}', '{}', now(), now()),
  ('b2b2b2b2-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-test-b@example.invalid', '{}', '{}', now(), now());

drop table if exists pg_temp.rls_results;
create temp table rls_results (n int, test text, result text);
grant insert, select on rls_results to authenticated;

-- Act as user A, exactly as the website's API would.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1a1a1a1-0000-4000-8000-000000000001","role":"authenticated"}', false);

do $$
declare
  a constant uuid := 'a1a1a1a1-0000-4000-8000-000000000001';
  b constant uuid := 'b2b2b2b2-0000-4000-8000-000000000002';
  k int;
begin
  select count(*) into k from public.profiles where id = a;
  insert into rls_results values (1, 'Member can read own profile', case when k = 1 then 'PASS' else 'FAIL' end);

  select count(*) into k from public.profiles where id = b;
  insert into rls_results values (2, 'Member cannot read another user''s profile', case when k = 0 then 'PASS' else 'FAIL' end);

  update public.profiles set display_name = 'Test A' where id = a;
  get diagnostics k = row_count;
  insert into rls_results values (3, 'Member can edit own display name', case when k = 1 then 'PASS' else 'FAIL' end);

  update public.profiles set display_name = 'hacked' where id = b;
  get diagnostics k = row_count;
  insert into rls_results values (4, 'Member cannot edit another user''s profile', case when k = 0 then 'PASS' else 'FAIL' end);

  begin
    update public.profiles set role = 'admin' where id = a;
    insert into rls_results values (5, 'Member cannot make themselves admin', 'FAIL');
  exception when others then
    insert into rls_results values (5, 'Member cannot make themselves admin', 'PASS');
  end;

  begin
    perform * from public.admin_list_users();
    insert into rls_results values (6, 'Member cannot list all users', 'FAIL');
  exception when others then
    insert into rls_results values (6, 'Member cannot list all users', 'PASS');
  end;

  begin
    perform public.admin_set_role(a, 'admin');
    insert into rls_results values (7, 'Member cannot call admin_set_role', 'FAIL');
  exception when others then
    insert into rls_results values (7, 'Member cannot call admin_set_role', 'PASS');
  end;

  begin
    insert into public.profiles (id, role) values (gen_random_uuid(), 'admin');
    insert into rls_results values (8, 'Member cannot insert a profile', 'FAIL');
  exception when others then
    insert into rls_results values (8, 'Member cannot insert a profile', 'PASS');
  end;
end $$;

-- Back to the editor's own role, then remove the test users (their profiles go with them).
reset role;
select set_config('request.jwt.claims', '', false);
delete from auth.users where email in ('rls-test-a@example.invalid', 'rls-test-b@example.invalid');

select n as "#", test, result from rls_results order by n;
