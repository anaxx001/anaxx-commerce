-- Structured, store-scoped catalogue attributes for Gadget Commerce Growth.
--
-- Additive only: no rows are backfilled, and the existing store_products RLS
-- policies and grants continue to govern these columns through store_id.
-- The runtime and admin request these fields optionally until this migration
-- is applied. See supabase/rollback/20270102180000_gadget_product_attributes.sql
-- for the destructive rollback.

alter table public.store_products add column if not exists brand text null;
alter table public.store_products add column if not exists model text null;
alter table public.store_products add column if not exists sku text null;
alter table public.store_products add column if not exists condition text null;
alter table public.store_products add column if not exists warranty_text text null;
alter table public.store_products add column if not exists authenticity_note text null;
alter table public.store_products add column if not exists specs jsonb null;
alter table public.store_products add column if not exists compatible_models jsonb null;

comment on column public.store_products.brand is
  'Owner-provided manufacturer/brand; used by Gadget catalogue filtering.';
comment on column public.store_products.model is
  'Owner-provided product model; compatibility uses exact normalized model tokens.';
comment on column public.store_products.sku is
  'Owner stock code, searchable but not treated as a price or product id.';
comment on column public.store_products.condition is
  'new, refurbished, open_box, or used. NULL means the store made no condition claim.';
comment on column public.store_products.warranty_text is
  'Owner-provided warranty statement. No storefront default is inferred.';
comment on column public.store_products.authenticity_note is
  'Owner-provided authenticity information. No storefront default is inferred.';
comment on column public.store_products.specs is
  'Ordered JSON array of {label,value} specification rows.';
comment on column public.store_products.compatible_models is
  'JSON array of device model strings the owner states this accessory fits.';

alter table public.store_products drop constraint if exists store_products_brand_length;
alter table public.store_products add constraint store_products_brand_length
  check (brand is null or char_length(btrim(brand)) between 1 and 60);

alter table public.store_products drop constraint if exists store_products_model_length;
alter table public.store_products add constraint store_products_model_length
  check (model is null or char_length(btrim(model)) between 1 and 80);

alter table public.store_products drop constraint if exists store_products_sku_length;
alter table public.store_products add constraint store_products_sku_length
  check (sku is null or char_length(btrim(sku)) between 1 and 60);

alter table public.store_products drop constraint if exists store_products_condition_check;
alter table public.store_products add constraint store_products_condition_check
  check (condition is null or condition in ('new', 'refurbished', 'open_box', 'used'));

alter table public.store_products drop constraint if exists store_products_warranty_length;
alter table public.store_products add constraint store_products_warranty_length
  check (warranty_text is null or char_length(btrim(warranty_text)) between 1 and 240);

alter table public.store_products drop constraint if exists store_products_authenticity_length;
alter table public.store_products add constraint store_products_authenticity_length
  check (authenticity_note is null or char_length(btrim(authenticity_note)) between 1 and 240);

alter table public.store_products drop constraint if exists store_products_specs_shape;
alter table public.store_products add constraint store_products_specs_shape
  check (specs is null or jsonb_typeof(specs) = 'array');

alter table public.store_products drop constraint if exists store_products_compatible_shape;
alter table public.store_products add constraint store_products_compatible_shape
  check (compatible_models is null or jsonb_typeof(compatible_models) = 'array');

create index if not exists store_products_brand_idx
  on public.store_products (store_id, lower(brand))
  where brand is not null;
