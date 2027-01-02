-- Destructive rollback for 20270102180000_gadget_product_attributes.sql.
-- This permanently removes all Gadget attribute values stored in these columns.

drop index if exists public.store_products_brand_idx;

alter table public.store_products
  drop column if exists compatible_models,
  drop column if exists specs,
  drop column if exists authenticity_note,
  drop column if exists warranty_text,
  drop column if exists condition,
  drop column if exists sku,
  drop column if exists model,
  drop column if exists brand;
