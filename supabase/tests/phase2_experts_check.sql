-- pnlpro.fit, phase 2 security self-test (expert applications and directory).
-- Paste into Supabase SQL Editor and click Run. It creates two throwaway users
-- (a member and an admin), runs the checks, deletes both users again, and prints PASS/FAIL.

delete from auth.users where email in ('rls-test-m@example.invalid', 'rls-test-adm@example.invalid');

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('c3c3c3c3-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-test-m@example.invalid', '{}', '{"full_name":"Rls Test Member"}', now(), now()),
  ('d4d4d4d4-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'rls-test-adm@example.invalid', '{}', '{}', now(), now());
update public.profiles set role = 'admin' where id = 'd4d4d4d4-0000-4000-8000-000000000004';

drop table if exists pg_temp.rls_results;
create temp table rls_results (n int, test text, result text);
grant insert, select on rls_results to authenticated, anon;

-- ---------- as the MEMBER ----------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3c3c3c3-0000-4000-8000-000000000003","role":"authenticated"}', false);

do $$
declare k int; app uuid;
begin
  -- 1 member can apply
  begin
    insert into public.expert_applications (headline, bio, markets, offerings, years_experience, links, agreed_terms)
    values ('Systematic futures trader and bot builder',
            repeat('I build and test systematic strategies. ', 5),
            array['futures','crypto'], array['build','course'], 7, array['https://example.com/me'], true)
    returning id into app;
    insert into rls_results values (1, 'Member can submit an application', 'PASS');
  exception when others then
    insert into rls_results values (1, 'Member can submit an application: ' || sqlerrm, 'FAIL');
  end;

  -- 2 cannot submit a second pending application
  begin
    insert into public.expert_applications (headline, bio, markets, offerings, years_experience, agreed_terms)
    values ('Another application headline', repeat('x', 120), array['forex'], array['course'], 1, true);
    insert into rls_results values (2, 'Member cannot have two pending applications', 'FAIL');
  exception when others then
    insert into rls_results values (2, 'Member cannot have two pending applications', 'PASS');
  end;

  -- 3 cannot submit an already-approved application
  begin
    insert into public.expert_applications (headline, bio, markets, offerings, years_experience, agreed_terms, status)
    values ('Self approved application', repeat('x', 120), array['forex'], array['course'], 1, true, 'approved');
    insert into rls_results values (3, 'Member cannot submit an application as approved', 'FAIL');
  exception when others then
    insert into rls_results values (3, 'Member cannot submit an application as approved', 'PASS');
  end;

  -- 4 cannot review (approve) applications
  begin
    perform public.admin_review_application(app, true, null);
    insert into rls_results values (4, 'Member cannot approve applications', 'FAIL');
  exception when others then
    insert into rls_results values (4, 'Member cannot approve applications', 'PASS');
  end;

  -- 5 cannot list all applications
  begin
    perform * from public.admin_list_applications();
    insert into rls_results values (5, 'Member cannot list all applications', 'FAIL');
  exception when others then
    insert into rls_results values (5, 'Member cannot list all applications', 'PASS');
  end;

  -- 6 cannot create an expert profile directly
  begin
    insert into public.experts (user_id, slug, headline, bio, markets, offerings, years_experience)
    values (auth.uid(), 'fake', 'Fake expert headline', repeat('x', 120), array['forex'], array['course'], 1);
    insert into rls_results values (6, 'Member cannot create an expert profile directly', 'FAIL');
  exception when others then
    insert into rls_results values (6, 'Member cannot create an expert profile directly', 'PASS');
  end;

  -- 7 cannot edit an application after submitting it
  begin
    update public.expert_applications set links = array['javascript:alert(1)'] where id = app;
    get diagnostics k = row_count;
    insert into rls_results values (7, 'Member cannot edit a submitted application', case when k = 0 then 'PASS' else 'FAIL' end);
  exception when others then
    insert into rls_results values (7, 'Member cannot edit a submitted application', 'PASS');
  end;
end $$;

-- ---------- as the ADMIN ----------
select set_config('request.jwt.claims', '{"sub":"d4d4d4d4-0000-4000-8000-000000000004","role":"authenticated"}', false);

do $$
declare app uuid; r text;
begin
  select id into app from public.admin_list_applications() where user_id = 'c3c3c3c3-0000-4000-8000-000000000003' and status = 'pending';
  insert into rls_results values (8, 'Admin sees the pending application', case when app is not null then 'PASS' else 'FAIL' end);
  begin
    perform public.admin_review_application(app, true, 'Welcome aboard');
    insert into rls_results values (9, 'Admin can approve it', 'PASS');
  exception when others then
    insert into rls_results values (9, 'Admin can approve it: ' || sqlerrm, 'FAIL');
  end;
  select role::text into r from public.profiles where id = 'c3c3c3c3-0000-4000-8000-000000000003';
  insert into rls_results values (10, 'Approval makes the user an expert', case when r = 'expert' then 'PASS' else 'FAIL (' || coalesce(r, 'null') || ')' end);
end $$;

-- ---------- as an ANONYMOUS visitor ----------
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);

do $$
declare k int;
begin
  select count(*) into k from public.get_experts() where display_name = 'Rls Test Member';
  insert into rls_results values (11, 'Visitors can see the approved expert in the directory', case when k = 1 then 'PASS' else 'FAIL' end);
  begin
    select count(*) into k from public.expert_applications;
    insert into rls_results values (12, 'Visitors cannot read applications', 'FAIL');
  exception when others then
    insert into rls_results values (12, 'Visitors cannot read applications', 'PASS');
  end;
end $$;

reset role;
select set_config('request.jwt.claims', '', false);
delete from auth.users where email in ('rls-test-m@example.invalid', 'rls-test-adm@example.invalid');

select n as "#", test, result from rls_results order by n;
