-- Preserve every template-specific client detail when importing a product.
-- The product table remains the existing store_products table; structured client
-- details are formatted into its description while variants stay in store_products.variants.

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
  v_details text;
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

  select string_agg(
    case key
      when 'size' then 'Size / quantity'
      when 'shade' then 'Shade / colour'
      when 'ingredients' then 'Ingredients'
      when 'usage' then 'How to use'
      when 'how_to_use' then 'How to use'
      when 'care_instructions' then 'Care instructions'
      when 'what_is_included' then 'What is included'
      when 'included_items' then 'What is included'
      when 'service_location' then 'Service location'
      when 'made_to_order_time' then 'Preparation time'
      else initcap(replace(key, '_', ' '))
    end || ': ' || btrim(value),
    E'\n' order by key
  )
  into v_details
  from jsonb_each_text(coalesce(v_submission.product_details, '{}'::jsonb))
  where key <> '_template_id' and nullif(btrim(value), '') is not null;

  v_description := concat_ws(E'\n\n',
    nullif(btrim(coalesce(v_submission.description,'')), ''),
    nullif(v_details, '')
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
