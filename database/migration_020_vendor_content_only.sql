-- Migration 020: vendor-editable brand content without theme access.
-- Vendors have no direct UPDATE policy on stores. This narrow RPC is the only
-- write path for approved business details and storefront copy.

drop policy if exists "stores member update" on public.stores;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.vendor_update_store_content_impl(
  p_store_id uuid,
  p_details jsonb default '{}'::jsonb,
  p_copy_container text default null,
  p_copy jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_theme jsonb;
  v_theme_text text;
  v_existing_copy jsonb;
begin
  if auth.uid() is null or not public.is_store_member(p_store_id) then
    raise exception 'You do not have access to this store.' using errcode = '42501';
  end if;
  if p_details is null or pg_catalog.jsonb_typeof(p_details) <> 'object'
     or p_copy is null or pg_catalog.jsonb_typeof(p_copy) <> 'object' then
    raise exception 'Invalid store content.' using errcode = '22023';
  end if;
  if exists (select 1 from pg_catalog.jsonb_object_keys(p_details) as k
    where k not in ('tagline','whatsapp_number','logo_url','currency')) then
    raise exception 'One or more store detail fields are not editable by vendors.' using errcode = '42501';
  end if;
  if p_copy_container is not null and p_copy_container not in ('copy','starterCopy') then
    raise exception 'Invalid content section.' using errcode = '22023';
  end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(p_copy)) > 120 then
    raise exception 'Too many content fields.' using errcode = '22023';
  end if;
  if exists (select 1 from pg_catalog.jsonb_each(p_copy) e
    where pg_catalog.jsonb_typeof(e.value) <> 'string' or pg_catalog.length(e.value #>> '{}') > 3000) then
    raise exception 'Content fields must be text under 3,000 characters.' using errcode = '22023';
  end if;

  update public.stores
     set tagline = case when p_details ? 'tagline' then nullif(pg_catalog.btrim(p_details->>'tagline'),'') else tagline end,
         whatsapp_number = case when p_details ? 'whatsapp_number' then nullif(pg_catalog.btrim(p_details->>'whatsapp_number'),'') else whatsapp_number end,
         logo_url = case when p_details ? 'logo_url' then nullif(pg_catalog.btrim(p_details->>'logo_url'),'') else logo_url end,
         currency = case when p_details ? 'currency' then pg_catalog.upper(p_details->>'currency') else currency end
   where id = p_store_id;

  if p_copy_container is not null and p_copy <> '{}'::jsonb then
    select theme into v_theme_text from public.stores where id = p_store_id for update;
    if v_theme_text is not null and left(pg_catalog.btrim(v_theme_text),1) = '{' then
      begin v_theme := v_theme_text::jsonb;
      exception when others then v_theme := '{}'::jsonb;
      end;
    else
      v_theme := pg_catalog.jsonb_build_object('preset', coalesce(v_theme_text,''));
    end if;
    v_existing_copy := coalesce(v_theme->p_copy_container, '{}'::jsonb);
    if pg_catalog.jsonb_typeof(v_existing_copy) = 'string' then
      begin v_existing_copy := (v_existing_copy #>> '{}')::jsonb;
      exception when others then v_existing_copy := '{}'::jsonb;
      end;
    end if;
    if pg_catalog.jsonb_typeof(v_existing_copy) <> 'object' then v_existing_copy := '{}'::jsonb; end if;
    v_theme := pg_catalog.jsonb_set(v_theme, array[p_copy_container],
      pg_catalog.to_jsonb((v_existing_copy || p_copy)::text), true);
    update public.stores set theme = v_theme::text where id = p_store_id;
  end if;
end;
$fn$;

revoke all on function private.vendor_update_store_content_impl(uuid,jsonb,text,jsonb) from public, anon;
grant execute on function private.vendor_update_store_content_impl(uuid,jsonb,text,jsonb) to authenticated;

create or replace function public.vendor_update_store_content(
  p_store_id uuid,
  p_details jsonb default '{}'::jsonb,
  p_copy_container text default null,
  p_copy jsonb default '{}'::jsonb
)
returns void
language sql
security invoker
set search_path = ''
as $fn$
  select private.vendor_update_store_content_impl($1,$2,$3,$4);
$fn$;

revoke all on function public.vendor_update_store_content(uuid,jsonb,text,jsonb) from public, anon;
grant execute on function public.vendor_update_store_content(uuid,jsonb,text,jsonb) to authenticated, service_role;
