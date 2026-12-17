-- Optional representative image for each store category.
-- Existing category rows remain valid with NULL; image uploads are optional.
alter table public.store_categories
  add column if not exists image_url text;

comment on column public.store_categories.image_url is
  'Optional public URL for the category cover/representative image.';
