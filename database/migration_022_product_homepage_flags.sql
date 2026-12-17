alter table public.store_products
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_new boolean not null default false;

comment on column public.store_products.is_featured is
  'Owner/vendor-selected product for the homepage Bestsellers section.';
comment on column public.store_products.is_new is
  'Owner/vendor-selected product for the homepage New Arrivals section.';