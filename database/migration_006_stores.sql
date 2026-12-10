-- ============================================================
-- ANAXX COMMERCE — Migration 006: Multi-store foundation (Phase 1)
-- Run AFTER schema.sql, policies.sql and migrations 002-005.
-- Additive only: creates two new tables, touches nothing existing.
-- Idempotent: safe to re-run (create table if not exists,
-- drop policy if exists, drop trigger if exists).
-- ============================================================
--
-- WHY THIS EXISTS
-- The admin console was a CMS for one site. Hosting a vendor's
-- store meant editing files or the database by hand. This phase
-- adds the data foundation so the owner can create a store in
-- the admin, add products with price/description/photos, and
-- manage it for the vendor — no per-site code.
--
-- SCOPE OF THIS PHASE
--   * public.stores          — one row per vendor storefront
--   * public.store_products  — the catalogue for each store
--   * RLS: anon reads only live stores + visible products,
--     the admin allow-list (public.is_admin()) keeps full access.
--
-- FUTURE WORK (deliberately NOT in this phase)
--   * No per-vendor auth. Right now every store is managed by
--     the single admin in public.admin_users. A later phase can
--     add store_members (store_id, user_id, role) and policies
--     that let a vendor log in and see only their own store.
--   * No public storefront template, no orders, no checkout.
--     The storefront will read these two tables per slug later.
--
-- Column notes:
--   slug          — URL key, e.g. /s/glow-beauty
--   status        — 'draft' (being set up) | 'live' (public) | 'archived'
--   theme         — template theme key, starts with 'navy-amber'
--   price_was     — optional "was" price for a strikethrough display
--   stock_status  — free text ('in_stock','low_stock','sold_out')
--   is_visible    — per-product switch, independent of stock
--   sort_order    — manual ordering in the catalogue
-- ============================================================

-- ------------------------------------------------------------
-- 1. Stores — one row per vendor storefront
-- ------------------------------------------------------------
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  owner_email text,
  whatsapp_number text,
  tagline text,
  logo_url text,
  theme text default 'navy-amber',
  currency text default 'NGN',
  status text default 'draft' check (status in ('draft','live','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.stores is
  'One row per hosted vendor storefront. Managed from the admin Stores view.';

-- unique slug is already indexed by the unique constraint; add the
-- lookup index for case-insensitive-ish resolve by lower(slug) later.
create index if not exists stores_slug_idx on public.stores (slug);
create index if not exists stores_status_idx on public.stores (status);

-- updated_at trigger — same pattern as every table in schema.sql
drop trigger if exists trg_stores_updated on public.stores;
create trigger trg_stores_updated before update on public.stores
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 2. Store products — the catalogue for each store
-- ------------------------------------------------------------
create table if not exists public.store_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  description text,
  price numeric(12,2),
  price_was numeric(12,2) null,
  currency text default 'NGN',
  category text,
  image_url text,
  images jsonb default '[]'::jsonb,
  stock_status text default 'in_stock',
  is_visible boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.store_products is
  'Catalogue items belonging to a store. Deleting a store cascades its products.';
comment on column public.store_products.price_was is
  'Optional original price, rendered as a strikethrough next to price.';

create index if not exists store_products_store_id_idx
  on public.store_products (store_id);
create index if not exists store_products_visible_idx
  on public.store_products (store_id, is_visible, sort_order);

drop trigger if exists trg_store_products_updated on public.store_products;
create trigger trg_store_products_updated before update on public.store_products
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 3. Row Level Security
-- Mirrors database/policies.sql exactly: one "<thing> public read"
-- policy for anon/authenticated SELECT, one "<thing> admin all"
-- policy gated on public.is_admin().
-- ------------------------------------------------------------
alter table public.stores enable row level security;
alter table public.store_products enable row level security;

-- stores: visitors see only live stores
drop policy if exists "stores public read" on public.stores;
create policy "stores public read" on public.stores
  for select using (status = 'live');

drop policy if exists "stores admin all" on public.stores;
create policy "stores admin all" on public.stores
  for all using (public.is_admin()) with check (public.is_admin());

-- store_products: visitors see only visible products of live stores.
-- The exists() subquery is itself filtered by the stores policy for
-- anon, so a draft/archived store's products never leak.
drop policy if exists "store products public read" on public.store_products;
create policy "store products public read" on public.store_products
  for select using (
    is_visible = true
    and exists (
      select 1 from public.stores s
      where s.id = store_products.store_id
        and s.status = 'live'
    )
  );

drop policy if exists "store products admin all" on public.store_products;
create policy "store products admin all" on public.store_products
  for all using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------
-- 4. Privileges (RLS is the real gate; these just let the roles
--    reach the tables at all — same split as migration_005_grants.sql)
-- ------------------------------------------------------------
grant select on public.stores to anon, authenticated;
grant select on public.store_products to anon, authenticated;
grant insert, update, delete on public.stores to authenticated;
grant insert, update, delete on public.store_products to authenticated;

-- ------------------------------------------------------------
-- 5. Verify (run these after the migration, expect 2 rows + policies)
-- ------------------------------------------------------------
-- select table_name from information_schema.tables
--   where table_schema = 'public' and table_name in ('stores','store_products');
-- select tablename, policyname, cmd from pg_policies
--   where schemaname = 'public' and tablename in ('stores','store_products')
--   order by tablename, policyname;
