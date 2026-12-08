-- pnlpro.fit, phase 2: expert applications, review, and the public directory.
-- Run once in the Supabase SQL Editor, after 20261208000100_profiles_and_roles.sql.
-- Safe to re-run: every step checks whether it has already been applied.
--
-- How it works:
--   * A member submits an application (one pending application at a time).
--   * An admin approves or rejects it with admin_review_application().
--   * Approving it creates the public expert profile and sets the role to
--     'expert'. An admin who applies keeps the admin role.
--   * Anyone, signed in or not, can browse public experts through
--     get_experts() and get_expert(slug). These return only public fields.
--   * Experts edit their own public profile; they cannot change their slug or
--     approve themselves.

-- 1. Allowed values ------------------------------------------------------------------
do $$ begin
  create type public.application_status as enum ('pending', 'approved', 'rejected', 'withdrawn');
exception when duplicate_object then null; end $$;

create or replace function public.valid_markets(m text[]) returns boolean
language sql immutable as $$
  select m is not null and cardinality(m) between 1 and 9
     and m <@ array['stocks','forex','futures','options','crypto','meme-coins','prediction-markets','algorithmic-trading','commodities']::text[];
$$;

create or replace function public.valid_offerings(o text[]) returns boolean
language sql immutable as $$
  select o is not null and cardinality(o) between 1 and 4
     and o <@ array['build','course','workshop','membership']::text[];
$$;

create or replace function public.valid_links(l text[]) returns boolean
language sql immutable as $$
  select l is null or (cardinality(l) <= 5
     and coalesce((select bool_and(x ~ '^https://[^\s<>"]+$' and char_length(x) between 11 and 300) from unnest(l) as x), true));
$$;

-- 2. Applications ---------------------------------------------------------------------
create table if not exists public.expert_applications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  headline         text not null check (char_length(headline) between 10 and 120),
  bio              text not null check (char_length(bio) between 100 and 4000),
  markets          text[] not null check (public.valid_markets(markets)),
  offerings        text[] not null check (public.valid_offerings(offerings)),
  years_experience int  not null check (years_experience between 0 and 60),
  links            text[] not null default '{}' check (public.valid_links(links)),
  agreed_terms     boolean not null check (agreed_terms),
  status           public.application_status not null default 'pending',
  admin_note       text check (char_length(admin_note) <= 1000),
  reviewed_by      uuid references public.profiles (id),
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now()
);

-- At most one pending application per user.
create unique index if not exists expert_applications_one_pending
  on public.expert_applications (user_id) where status = 'pending';

alter table public.expert_applications enable row level security;

drop policy if exists "applications: read own" on public.expert_applications;
create policy "applications: read own" on public.expert_applications
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "applications: submit own" on public.expert_applications;
create policy "applications: submit own" on public.expert_applications
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and exists (select 1 from public.profiles where id = auth.uid() and role in ('member', 'admin'))
  );

revoke all on public.expert_applications from anon, authenticated;
grant select on public.expert_applications to authenticated;
grant insert (headline, bio, markets, offerings, years_experience, links, agreed_terms)
  on public.expert_applications to authenticated;

-- 3. Expert profiles --------------------------------------------------------------------
create table if not exists public.experts (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  headline         text not null check (char_length(headline) between 10 and 120),
  bio              text not null check (char_length(bio) between 100 and 4000),
  markets          text[] not null check (public.valid_markets(markets)),
  offerings        text[] not null check (public.valid_offerings(offerings)),
  years_experience int  not null check (years_experience between 0 and 60),
  links            text[] not null default '{}' check (public.valid_links(links)),
  is_public        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

alter table public.experts enable row level security;

drop policy if exists "experts: read own" on public.experts;
create policy "experts: read own" on public.experts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "experts: update own" on public.experts;
create policy "experts: update own" on public.experts
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.experts from anon, authenticated;
grant select on public.experts to authenticated;
grant update (headline, bio, markets, offerings, years_experience, links, is_public)
  on public.experts to authenticated;

create or replace function public.experts_touch() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists experts_touch on public.experts;
create trigger experts_touch before update on public.experts
  for each row execute function public.experts_touch();

-- 4. Public directory (read-only, public fields only) --------------------------
create or replace function public.get_experts()
returns table (slug text, display_name text, avatar_url text, country text, headline text,
               markets text[], offerings text[], years_experience int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.slug, p.display_name, p.avatar_url, p.country, e.headline,
         e.markets, e.offerings, e.years_experience, e.created_at
  from public.experts e
  join public.profiles p on p.id = e.user_id
  where e.is_public and p.role in ('expert', 'admin')
  order by e.created_at desc;
$$;

create or replace function public.get_expert(p_slug text)
returns table (slug text, display_name text, avatar_url text, country text, headline text, bio text,
               markets text[], offerings text[], years_experience int, links text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.slug, p.display_name, p.avatar_url, p.country, e.headline, e.bio,
         e.markets, e.offerings, e.years_experience, e.links, e.created_at
  from public.experts e
  join public.profiles p on p.id = e.user_id
  where e.slug = p_slug and e.is_public and p.role in ('expert', 'admin');
$$;

grant execute on function public.get_experts() to anon, authenticated;
grant execute on function public.get_expert(text) to anon, authenticated;

-- 5. Withdraw (applicant) and review (admin) -----------------------------------------
create or replace function public.withdraw_application(app_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.expert_applications
     set status = 'withdrawn'
   where id = app_id and user_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'no pending application to withdraw' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.expert_slug_for(uid uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  base text;
  candidate text;
begin
  select trim(both '-' from lower(regexp_replace(coalesce(display_name, ''), '[^a-zA-Z0-9]+', '-', 'g')))
    into base from public.profiles where id = uid;
  if base is null or base = '' then base := 'expert'; end if;
  base := left(base, 40);
  candidate := base;
  if exists (select 1 from public.experts where slug = candidate and user_id <> uid) then
    candidate := base || '-' || left(replace(uid::text, '-', ''), 6);
  end if;
  return candidate;
end;
$$;

create or replace function public.admin_list_applications()
returns table (id uuid, user_id uuid, email text, display_name text, headline text, bio text,
               markets text[], offerings text[], years_experience int, links text[],
               status public.application_status, admin_note text, created_at timestamptz, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select a.id, a.user_id, u.email::text, p.display_name, a.headline, a.bio, a.markets, a.offerings,
           a.years_experience, a.links, a.status, a.admin_note, a.created_at, a.reviewed_at
    from public.expert_applications a
    join public.profiles p on p.id = a.user_id
    join auth.users u on u.id = a.user_id
    order by (a.status = 'pending') desc, a.created_at desc;
end;
$$;

create or replace function public.admin_review_application(app_id uuid, approve boolean, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.expert_applications%rowtype;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select * into a from public.expert_applications where id = app_id for update;
  if not found then
    raise exception 'application not found' using errcode = 'P0002';
  end if;
  if a.status <> 'pending' then
    raise exception 'this application was already %', a.status using errcode = '22023';
  end if;

  update public.expert_applications
     set status = case when approve then 'approved'::public.application_status else 'rejected' end,
         admin_note = left(note, 1000),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = app_id;

  if approve then
    insert into public.experts (user_id, slug, headline, bio, markets, offerings, years_experience, links)
    values (a.user_id, public.expert_slug_for(a.user_id), a.headline, a.bio, a.markets, a.offerings,
            a.years_experience, a.links)
    on conflict (user_id) do update
      set headline = excluded.headline, bio = excluded.bio, markets = excluded.markets,
          offerings = excluded.offerings, years_experience = excluded.years_experience,
          links = excluded.links;
    update public.profiles set role = 'expert' where id = a.user_id and role = 'member';
  end if;
end;
$$;

revoke all on function public.withdraw_application(uuid) from public, anon;
revoke all on function public.admin_list_applications() from public, anon;
revoke all on function public.admin_review_application(uuid, boolean, text) from public, anon;
revoke all on function public.expert_slug_for(uuid) from public, anon, authenticated;
grant execute on function public.withdraw_application(uuid) to authenticated;
grant execute on function public.admin_list_applications() to authenticated;
grant execute on function public.admin_review_application(uuid, boolean, text) to authenticated;

-- Tidy-up from phase 1: is_admin() needs no anonymous access.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
