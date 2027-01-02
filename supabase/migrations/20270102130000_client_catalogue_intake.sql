-- Client product catalogue intake portal.
-- Public clients never receive direct table access: the token-authenticated
-- Supabase Edge Function is the only public entry point. Admin review remains
-- inside the authenticated Anaxx console.

create table if not exists public.client_catalogue_access (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  intake_id uuid references public.client_intakes(id) on delete set null,
  token_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz
);

create index if not exists client_catalogue_access_store_idx
  on public.client_catalogue_access(store_id, created_at desc);

create table if not exists public.client_catalogue_submissions (
  id uuid primary key default gen_random_uuid(),
  access_id uuid not null references public.client_catalogue_access(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  product_name text not null check (char_length(btrim(product_name)) between 2 and 120),
  description text check (description is null or char_length(description) <= 3000),
  category text not null check (char_length(btrim(category)) between 1 and 60),
  price numeric(14,2) check (price is null or price > 0),
  price_was numeric(14,2) check (price_was is null or price_was > 0),
  product_details jsonb not null default '{}'::jsonb,
  stock_status text not null default 'in_stock' check (stock_status in ('in_stock','low_stock','sold_out')),
  variants jsonb not null default '[]'::jsonb,
  image_upload_ids uuid[] not null default '{}'::uuid[],
  status text not null default 'submitted' check (status in ('submitted','needs_changes','rejected','imported')),
  admin_note text,
  client_response text,
  imported_product_id uuid references public.store_products(id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (price_was is null or price is null or price_was > price),
  check (jsonb_typeof(variants) = 'array'),
  check (jsonb_typeof(product_details) = 'object'),
  check (cardinality(image_upload_ids) between 1 and 6)
);

create index if not exists client_catalogue_submissions_store_idx
  on public.client_catalogue_submissions(store_id, status, submitted_at desc);
create index if not exists client_catalogue_submissions_access_idx
  on public.client_catalogue_submissions(access_id, created_at desc);

create table if not exists public.client_catalogue_uploads (
  id uuid primary key default gen_random_uuid(),
  access_id uuid not null references public.client_catalogue_access(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  submission_id uuid references public.client_catalogue_submissions(id) on delete set null,
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','image/gif')),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 5242880),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists client_catalogue_uploads_access_idx
  on public.client_catalogue_uploads(access_id, created_at desc);
create index if not exists client_catalogue_uploads_submission_idx
  on public.client_catalogue_uploads(submission_id);

alter table public.client_catalogue_access enable row level security;
alter table public.client_catalogue_submissions enable row level security;
alter table public.client_catalogue_uploads enable row level security;

grant select, insert, update, delete on public.client_catalogue_access to authenticated;
grant select, insert, update, delete on public.client_catalogue_submissions to authenticated;
grant select, insert, update, delete on public.client_catalogue_uploads to authenticated;

drop policy if exists "client catalogue access admin all" on public.client_catalogue_access;
create policy "client catalogue access admin all"
  on public.client_catalogue_access for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "client catalogue submissions admin all" on public.client_catalogue_submissions;
create policy "client catalogue submissions admin all"
  on public.client_catalogue_submissions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "client catalogue uploads admin all" on public.client_catalogue_uploads;
create policy "client catalogue uploads admin all"
  on public.client_catalogue_uploads for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalogue-submissions','catalogue-submissions',false,5242880,
  array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "catalogue submission images admin read" on storage.objects;
create policy "catalogue submission images admin read"
  on storage.objects for select to authenticated
  using (bucket_id = 'catalogue-submissions' and public.is_admin());

-- The only operation that turns a client submission into a store product.
-- It is invoker-rights, admin-only, and transactional: product creation and
-- submission status change either both happen or neither does.
create or replace function public.admin_import_client_catalogue_submission(
  p_submission_id uuid,
  p_image_urls text[]
) returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
  v_submission public.client_catalogue_submissions%rowtype;
  v_store public.stores%rowtype;
  v_product_id uuid;
  v_description text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.';
  end if;

  if p_image_urls is null or cardinality(p_image_urls) < 1 or cardinality(p_image_urls) > 6 then
    raise exception 'A product must have between one and six approved images.';
  end if;

  select * into v_submission
  from public.client_catalogue_submissions
  where id = p_submission_id
  for update;

  if not found then raise exception 'Product submission not found.'; end if;
  if v_submission.status not in ('submitted','needs_changes') then
    raise exception 'This product submission is no longer awaiting approval.';
  end if;

  select * into v_store from public.stores where id = v_submission.store_id;
  if not found then raise exception 'The destination store no longer exists.'; end if;

  if exists (
    select 1 from unnest(p_image_urls) as u(image_url)
    where u.image_url is null
       or u.image_url not like 'https://rartqeehwlaonuwibrzf.supabase.co/storage/v1/object/public/media/stores/' || v_store.slug || '/products/%'
  ) then
    raise exception 'Product images must be uploaded to this store media folder.';
  end if;

  v_description := concat_ws(E'\n\n',
    nullif(btrim(coalesce(v_submission.description,'')), ''),
    nullif(concat_ws(E'\n',
      case when nullif(btrim(v_submission.product_details->>'size'),'') is not null then 'Size / quantity: ' || btrim(v_submission.product_details->>'size') end,
      case when nullif(btrim(v_submission.product_details->>'shade'),'') is not null then 'Shade / colour: ' || btrim(v_submission.product_details->>'shade') end,
      case when nullif(btrim(v_submission.product_details->>'ingredients'),'') is not null then 'Ingredients: ' || btrim(v_submission.product_details->>'ingredients') end,
      case when nullif(btrim(v_submission.product_details->>'usage'),'') is not null then 'How to use: ' || btrim(v_submission.product_details->>'usage') end
    ), '')
  );

  insert into public.store_products (
    store_id, name, description, price, price_was, currency, category,
    image_url, images, stock_status, is_visible, is_featured, is_new,
    sort_order, variants
  ) values (
    v_submission.store_id,
    v_submission.product_name,
    nullif(v_description,''),
    v_submission.price,
    v_submission.price_was,
    coalesce(v_store.currency,'NGN'),
    v_submission.category,
    p_image_urls[1],
    to_jsonb(p_image_urls),
    v_submission.stock_status,
    false,
    false,
    false,
    coalesce((select max(sort_order) + 10 from public.store_products where store_id = v_submission.store_id),10),
    v_submission.variants
  ) returning id into v_product_id;

  update public.client_catalogue_submissions
  set status = 'imported',
      imported_product_id = v_product_id,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_submission_id;

  return v_product_id;
end;
$function$;

revoke all on function public.admin_import_client_catalogue_submission(uuid,text[]) from public, anon;
grant execute on function public.admin_import_client_catalogue_submission(uuid,text[]) to authenticated;
