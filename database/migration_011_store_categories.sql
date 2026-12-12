-- =====================================================================
-- migration_011_store_categories.sql
--
-- Per-store editable category list.
--
-- Before this migration a category was nothing but free text typed on each
-- product row. Two products could say "Wigs" and "wigs" and the storefront
-- counted them as two categories, and there was no way to rename, reorder or
-- remove a category without editing every product that used it.
--
-- After this migration each store owns a list of categories. The product
-- column store_products.category is NOT removed and NOT rewritten by anything
-- in here: deleting a category row only removes the chip/heading, never a
-- product and never a product's text. The runtime reads this table ordered by
-- display_order, and falls back to the old product-derived list whenever a
-- store has no rows here.
--
-- Additive and idempotent: safe to run twice. Nothing existing is altered.
-- =====================================================================

create table if not exists public.store_categories (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores(id) on delete cascade,
  name          text not null,
  display_order integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint store_categories_name_not_blank check (length(btrim(name)) > 0),
  constraint store_categories_name_length check (length(btrim(name)) <= 60)
);

-- One row per spelling per store: "Wigs" and "wigs" collide on purpose so a
-- store cannot end up with two visually identical categories.
create unique index if not exists store_categories_store_name_key
  on public.store_categories (store_id, lower(name));

create index if not exists store_categories_store_order_idx
  on public.store_categories (store_id, display_order);

drop trigger if exists store_categories_set_updated_at on public.store_categories;
create trigger store_categories_set_updated_at
  before update on public.store_categories
  for each row execute function public.set_updated_at();

-- ---------- access control ----------
-- Mirrors store_products exactly:
--   admin      -> full control           (is_admin())
--   vendor     -> own store only         (is_store_member(store_id))
--   everyone   -> read-only, and only for a store that is live
-- RLS was already enabled on store_products/stores; nothing here narrows it.

alter table public.store_categories enable row level security;

drop policy if exists "store categories admin all" on public.store_categories;
create policy "store categories admin all"
  on public.store_categories for all
  using (is_admin())
  with check (is_admin());

drop policy if exists "store categories member all" on public.store_categories;
create policy "store categories member all"
  on public.store_categories for all
  using (is_store_member(store_id))
  with check (is_store_member(store_id));

drop policy if exists "store categories public read" on public.store_categories;
create policy "store categories public read"
  on public.store_categories for select
  using (
    exists (
      select 1 from public.stores s
      where s.id = store_categories.store_id and s.status = 'live'
    )
  );

-- PostgREST needs the table grants as well as the policies.
grant select on public.store_categories to anon;
grant select, insert, update, delete on public.store_categories to authenticated;
grant all on public.store_categories to service_role;

-- =====================================================================
-- BACKFILL -- RUN-ONCE (safe to re-run: conflicts are skipped)
--
-- Copies every distinct (store_id, category) pair already sitting in
-- store_products into the new table, alphabetical within each store. Trimmed,
-- case-insensitively deduped (first spelling encountered wins), blanks dropped.
-- display_order is 10, 20, 30... so a new category can be slotted between two
-- existing ones later without renumbering everything.
-- =====================================================================

insert into public.store_categories (store_id, name, display_order)
select
  t.store_id,
  t.name,
  10 * row_number() over (partition by t.store_id order by lower(t.name), t.name)
from (
  select distinct on (p.store_id, lower(btrim(p.category)))
    p.store_id,
    btrim(p.category) as name
  from public.store_products p
  where p.category is not null
    and btrim(p.category) <> ''
  order by p.store_id, lower(btrim(p.category)), btrim(p.category), p.created_at
) t
on conflict (store_id, lower(name)) do nothing;

-- =====================================================================
-- ROLLBACK (manual, only if this ever has to go)
--   drop table if exists public.store_categories;
-- Product rows are untouched by that too; the runtime falls back to the
-- product-derived category list on its own.
-- =====================================================================
