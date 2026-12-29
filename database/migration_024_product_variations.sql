-- Product variation groups shared by Starter and Growth storefronts.
-- Existing products remain compatible through the empty-array default.
alter table public.store_products
  add column if not exists variants jsonb not null default '[]'::jsonb;

alter table public.store_products
  add constraint store_products_variants_array_check
  check (jsonb_typeof(variants) = 'array');

comment on column public.store_products.variants is
  'Product option groups: id, name, required, and options with label, priceDelta and available.';
