-- Destructive rollback for 20270102195458_generic_template_product_attributes.sql.
-- This permanently removes all template-specific attribute values stored in
-- public.store_products.template_attributes.

alter table public.store_products
  drop constraint if exists store_products_template_attributes_object;

alter table public.store_products
  drop column if exists template_attributes;
