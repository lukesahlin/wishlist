-- Snag — initial schema + row-level security.
-- Mirrors lib/types.ts. Apply with: supabase db push  (or paste into the SQL editor)

create extension if not exists "pgcrypto";

-- ── profiles ────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  push_token    text,
  currency      text not null default 'USD',
  created_at    timestamptz not null default now()
);

-- ── lists ───────────────────────────────────────────────────────────────────
create table if not exists public.lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  emoji       text not null default '🛍️',
  color       text not null default '#5b5bf0',
  sort_order  bigint not null default 0,
  is_shared   boolean not null default false,
  share_slug  text unique,
  created_at  timestamptz not null default now()
);
create index if not exists lists_user_idx on public.lists (user_id);

-- ── items ───────────────────────────────────────────────────────────────────
create table if not exists public.items (
  id            uuid primary key default gen_random_uuid(),
  list_id       uuid not null references public.lists (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  title         text not null,
  image_url     text,
  source_url    text,
  retailer      text,
  upc           text,
  category      text,
  notes         text,
  target_price  numeric(12,2),
  must_have     boolean not null default false,
  currency      text not null default 'USD',
  saved_price   numeric(12,2),
  sort_order    bigint not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists items_list_idx on public.items (list_id);
create index if not exists items_user_idx on public.items (user_id);

-- ── offers (one row per retailer per refresh) ────────────────────────────────
create table if not exists public.offers (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items (id) on delete cascade,
  retailer    text not null,
  url         text,
  price       numeric(12,2) not null,
  currency    text not null default 'USD',
  in_stock    boolean not null default true,
  shipping    numeric(12,2) not null default 0,
  fetched_at  timestamptz not null default now()
);
create index if not exists offers_item_idx on public.offers (item_id);

-- ── price history (powers the chart + drop detection) ────────────────────────
create table if not exists public.price_history (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items (id) on delete cascade,
  price       numeric(12,2) not null,
  captured_at timestamptz not null default now()
);
create index if not exists price_history_item_idx on public.price_history (item_id, captured_at);

-- ── alerts ───────────────────────────────────────────────────────────────────
create table if not exists public.alerts (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  type        text not null check (type in ('price_drop','target_hit','back_in_stock')),
  retailer    text not null,
  old_price   numeric(12,2),
  new_price   numeric(12,2) not null,
  currency    text not null default 'USD',
  seen        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists alerts_user_idx on public.alerts (user_id, created_at desc);

-- ── Row-level security: every table is private to its owner ──────────────────
alter table public.profiles      enable row level security;
alter table public.lists         enable row level security;
alter table public.items         enable row level security;
alter table public.offers        enable row level security;
alter table public.price_history enable row level security;
alter table public.alerts        enable row level security;

create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "own lists" on public.lists
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own items" on public.items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own alerts" on public.alerts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- offers/price_history are owned transitively via their item.
create policy "own offers" on public.offers
  for all using (
    exists (select 1 from public.items i where i.id = offers.item_id and i.user_id = auth.uid())
  );

create policy "own price_history" on public.price_history
  for all using (
    exists (select 1 from public.items i where i.id = price_history.item_id and i.user_id = auth.uid())
  );

-- Public read for shared lists (gifting use case).
create policy "public shared lists" on public.lists
  for select using (is_shared = true);
create policy "public shared items" on public.items
  for select using (
    exists (select 1 from public.lists l where l.id = items.list_id and l.is_shared = true)
  );

-- Auto-create a profile row when a user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
