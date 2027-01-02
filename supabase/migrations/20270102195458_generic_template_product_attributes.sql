-- Generic structured product attributes shared by template-aware storefronts.
--
-- Additive only. Existing Gadget-specific columns remain unchanged.
-- Existing rows receive an empty object; no product data is rewritten.
-- Existing store_products RLS policies and grants continue to govern access.
-- This migration does not alter policies, grants, triggers, or indexes.
--
-- Destructive rollback: supabase/rollback/20270102195458_generic_template_product_attributes.sql

alter table public.store_products
  add column if not exists template_attributes jsonb not null default '{}'::jsonb;

alter table public.store_products
  drop constraint if exists store_products_template_attributes_object;

alter table public.store_products
  add constraint store_products_template_attributes_object
  check (jsonb_typeof(template_attributes) = 'object');

comment on column public.store_products.template_attributes is
  'Template-specific structured product attributes stored as a JSON object. Keys and value shapes are defined by the active storefront template; shared product fields and Gadget-specific columns remain separate.';
