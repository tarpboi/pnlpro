-- pnlpro.fit, phase 3: listings, orders, order messages, payouts.
-- Run once in the Supabase SQL Editor, after the phase 2 migrations. Safe to re-run.
--
-- Money flow ("separate charges and transfers"):
--   1. Buyer pays through Stripe Checkout; the charge lands on the platform account.
--   2. The expert delivers (order messages).
--   3. The buyer accepts (or an admin releases), and an Edge Function transfers
--      amount - fee to the expert's connected Stripe account.
-- Orders are created and moved to paid / completed / refunded only by Edge
-- Functions using the service role, never directly by the browser.

-- 1. Settings --------------------------------------------------------------------------
create table if not exists public.platform_settings (
  id        int primary key default 1 check (id = 1),
  fee_bps   int not null default 1500 check (fee_bps between 0 and 5000),   -- 1500 = 15%
  currency  text not null default 'usd' check (currency ~ '^[a-z]{3}$')
);
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;
alter table public.platform_settings enable row level security;
drop policy if exists "settings: read" on public.platform_settings;
create policy "settings: read" on public.platform_settings for select to anon, authenticated using (true);
revoke all on public.platform_settings from anon, authenticated;
grant select on public.platform_settings to anon, authenticated;

create or replace function public.admin_set_fee(new_fee_bps int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  update public.platform_settings set fee_bps = new_fee_bps where id = 1;
end; $$;
revoke all on function public.admin_set_fee(int) from public, anon;
grant execute on function public.admin_set_fee(int) to authenticated;

-- 2. Payout fields on experts (written only by Edge Functions) --------------------
alter table public.experts add column if not exists stripe_account_id text;
alter table public.experts add column if not exists payouts_enabled boolean not null default false;

-- Is this user a publicly listed, payout-ready expert? (used by policies and functions)
create or replace function public.expert_is_listed(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.experts e join public.profiles p on p.id = e.user_id
    where e.user_id = uid and e.is_public and p.role in ('expert', 'admin')
  );
$$;
grant execute on function public.expert_is_listed(uuid) to anon, authenticated;

-- 3. Listings ----------------------------------------------------------------------------
do $$ begin
  create type public.listing_status as enum ('draft', 'published', 'suspended');
exception when duplicate_object then null; end $$;

create table if not exists public.listings (
  id            uuid primary key default gen_random_uuid(),
  expert_id     uuid not null default auth.uid() references public.experts (user_id) on delete cascade,
  kind          text not null check (kind in ('build', 'course', 'workshop', 'membership')),
  title         text not null check (char_length(title) between 5 and 100),
  summary       text not null check (char_length(summary) between 20 and 280),
  body          text not null check (char_length(body) between 50 and 8000),
  price_cents   int  not null check (price_cents between 500 and 10000000),
  delivery_days int  check (delivery_days between 1 and 365),
  status        public.listing_status not null default 'draft',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists listings_expert on public.listings (expert_id);
create index if not exists listings_published on public.listings (status, created_at desc);

alter table public.listings enable row level security;

drop policy if exists "listings: read published" on public.listings;
create policy "listings: read published" on public.listings
  for select to anon, authenticated
  using (status = 'published' and public.expert_is_listed(expert_id));

drop policy if exists "listings: read own" on public.listings;
create policy "listings: read own" on public.listings
  for select to authenticated
  using (expert_id = auth.uid() or public.is_admin());

drop policy if exists "listings: create own" on public.listings;
create policy "listings: create own" on public.listings
  for insert to authenticated
  with check (expert_id = auth.uid() and status <> 'suspended'
              and exists (select 1 from public.experts where user_id = auth.uid()));

drop policy if exists "listings: update own" on public.listings;
create policy "listings: update own" on public.listings
  for update to authenticated
  using (expert_id = auth.uid())
  with check (expert_id = auth.uid() and status <> 'suspended');

drop policy if exists "listings: delete own draft" on public.listings;
create policy "listings: delete own draft" on public.listings
  for delete to authenticated
  using (expert_id = auth.uid() and status = 'draft');

revoke all on public.listings from anon, authenticated;
grant select on public.listings to anon, authenticated;
grant insert (kind, title, summary, body, price_cents, delivery_days, status) on public.listings to authenticated;
grant update (kind, title, summary, body, price_cents, delivery_days, status) on public.listings to authenticated;
grant delete on public.listings to authenticated;

create or replace function public.listings_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'suspended' and new.status <> 'suspended' and not public.is_admin() then
    raise exception 'this listing was suspended by an admin' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end; $$;
drop trigger if exists listings_before_update on public.listings;
create trigger listings_before_update before update on public.listings
  for each row execute function public.listings_before_update();

create or replace function public.admin_set_listing_status(lid uuid, new_status public.listing_status) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  update public.listings set status = new_status where id = lid;
end; $$;
revoke all on function public.admin_set_listing_status(uuid, public.listing_status) from public, anon;
grant execute on function public.admin_set_listing_status(uuid, public.listing_status) to authenticated;

-- Public marketplace reads: listing + the expert's public name.
create or replace function public.get_listings(p_kind text default null, p_expert_slug text default null)
returns table (id uuid, kind text, title text, summary text, price_cents int, currency text, delivery_days int,
               expert_slug text, expert_name text, expert_avatar text, markets text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.kind, l.title, l.summary, l.price_cents, s.currency, l.delivery_days,
         e.slug, p.display_name, p.avatar_url, e.markets, l.created_at
  from public.listings l
  join public.experts e on e.user_id = l.expert_id
  join public.profiles p on p.id = e.user_id
  cross join public.platform_settings s
  where l.status = 'published' and e.is_public and p.role in ('expert', 'admin')
    and (p_kind is null or l.kind = p_kind)
    and (p_expert_slug is null or e.slug = p_expert_slug)
  order by l.created_at desc;
$$;

create or replace function public.get_listing(p_id uuid)
returns table (id uuid, kind text, title text, summary text, body text, price_cents int, currency text, delivery_days int,
               expert_slug text, expert_name text, expert_avatar text, expert_headline text, payouts_ready boolean)
language sql stable security definer set search_path = public as $$
  select l.id, l.kind, l.title, l.summary, l.body, l.price_cents, s.currency, l.delivery_days,
         e.slug, p.display_name, p.avatar_url, e.headline, e.payouts_enabled
  from public.listings l
  join public.experts e on e.user_id = l.expert_id
  join public.profiles p on p.id = e.user_id
  cross join public.platform_settings s
  where l.id = p_id and l.status = 'published' and e.is_public and p.role in ('expert', 'admin');
$$;
grant execute on function public.get_listings(text, text) to anon, authenticated;
grant execute on function public.get_listing(uuid) to anon, authenticated;

-- 4. Orders ---------------------------------------------------------------------------------
do $$ begin
  create type public.order_status as enum ('pending', 'paid', 'in_progress', 'delivered', 'completed', 'refunded', 'cancelled');
exception when duplicate_object then null; end $$;

create table if not exists public.orders (
  id                    uuid primary key default gen_random_uuid(),
  buyer_id              uuid not null references public.profiles (id) on delete restrict,
  expert_id             uuid not null references public.experts (user_id) on delete restrict,
  listing_id            uuid references public.listings (id) on delete set null,
  kind                  text not null,
  title                 text not null,
  amount_cents          int  not null check (amount_cents > 0),
  fee_cents             int  not null check (fee_cents >= 0),
  currency              text not null,
  requirements          text check (char_length(requirements) <= 4000),
  status                public.order_status not null default 'pending',
  stripe_session_id     text unique,
  stripe_payment_intent text,
  stripe_charge_id      text,
  stripe_transfer_id    text,
  created_at            timestamptz not null default now(),
  paid_at               timestamptz,
  delivered_at          timestamptz,
  completed_at          timestamptz
);
create index if not exists orders_buyer on public.orders (buyer_id, created_at desc);
create index if not exists orders_expert on public.orders (expert_id, created_at desc);

alter table public.orders enable row level security;
drop policy if exists "orders: read participants" on public.orders;
create policy "orders: read participants" on public.orders
  for select to authenticated
  using (buyer_id = auth.uid() or expert_id = auth.uid() or public.is_admin());
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;   -- no insert/update: Edge Functions and the functions below only

create or replace function public.order_participant(oid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders o where o.id = oid and (o.buyer_id = auth.uid() or o.expert_id = auth.uid()))
         or public.is_admin();
$$;
grant execute on function public.order_participant(uuid) to authenticated;

-- Expert moves a paid order along.
create or replace function public.expert_update_order(oid uuid, next_status public.order_status) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = oid for update;
  if not found or o.expert_id <> auth.uid() then raise exception 'not your order' using errcode = '42501'; end if;
  if next_status = 'in_progress' and o.status = 'paid' then
    update public.orders set status = 'in_progress' where id = oid;
  elsif next_status = 'delivered' and o.status in ('paid', 'in_progress') then
    update public.orders set status = 'delivered', delivered_at = now() where id = oid;
  else
    raise exception 'cannot move this order from % to %', o.status, next_status using errcode = '22023';
  end if;
end; $$;
revoke all on function public.expert_update_order(uuid, public.order_status) from public, anon;
grant execute on function public.expert_update_order(uuid, public.order_status) to authenticated;

create or replace function public.admin_list_orders()
returns table (id uuid, title text, kind text, amount_cents int, fee_cents int, currency text, status public.order_status,
               buyer_email text, expert_name text, created_at timestamptz, paid_at timestamptz, completed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select o.id, o.title, o.kind, o.amount_cents, o.fee_cents, o.currency, o.status,
           u.email::text, p.display_name, o.created_at, o.paid_at, o.completed_at
    from public.orders o
    join auth.users u on u.id = o.buyer_id
    join public.profiles p on p.id = o.expert_id
    where o.status <> 'pending'
    order by o.created_at desc;
end; $$;
revoke all on function public.admin_list_orders() from public, anon;
grant execute on function public.admin_list_orders() to authenticated;

-- 5. Order messages -----------------------------------------------------------------------
create table if not exists public.order_messages (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  sender_id  uuid not null default auth.uid() references public.profiles (id),
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists order_messages_order on public.order_messages (order_id, created_at);
alter table public.order_messages enable row level security;

drop policy if exists "messages: read participants" on public.order_messages;
create policy "messages: read participants" on public.order_messages
  for select to authenticated using (public.order_participant(order_id));

drop policy if exists "messages: write participants" on public.order_messages;
create policy "messages: write participants" on public.order_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.order_participant(order_id)
              and exists (select 1 from public.orders o where o.id = order_id and o.status <> 'pending'));

revoke all on public.order_messages from anon, authenticated;
grant select on public.order_messages to authenticated;
grant insert (order_id, body) on public.order_messages to authenticated;

-- Names of the people in an order thread (participants only).
create or replace function public.order_people(oid uuid)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.avatar_url from public.orders o
  join public.profiles p on p.id in (o.buyer_id, o.expert_id)
  where o.id = oid and public.order_participant(oid);
$$;
grant execute on function public.order_people(uuid) to authenticated;
