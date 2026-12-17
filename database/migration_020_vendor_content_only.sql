-- Migration 020: vendor-editable brand content without theme access.
-- Vendors may update approved business details and copy only through this RPC.
-- Direct vendor UPDATE on stores is deliberately removed; admin RLS remains.

drop policy if exists "stores member update" on public.stores;

create or replace function public.vendor_update_store_content(
  p_store_id uuid,
  p_details jsonb default '{}'::jsonb,
  p_copy_container text default null,
  p_copy jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_theme jsonb;
  v_theme_text text;
  v_existing_copy jsonb;
begin
  if auth.uid() is null or not public.is_store_member(p_store_id) then
    raise exception 'You do not have access to this store.' using errcode = '42501';
  end if;
  if p_details is null or jsonb_typeof(p_details) <> 'object'
     or p_copy is null or jsonb_typeof(p_copy) <> 'object' then
    raise exception 'Invalid store content.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_details) k
    where k not in ('tagline','whatsapp_number','logo_url','currency')) then
    raise exception 'One or more store detail fields are not editable by vendors.' using errcode = '42501';
  end if;
  if p_copy_container is not null and p_copy_container not in ('copy','starterCopy') then
    raise exception 'Invalid content section.' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(p_copy)) > 120 then
    raise exception 'Too many content fields.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each(p_copy) e
    where jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 3000) then
    raise exception 'Content fields must be text under 3,000 characters.' using errcode = '22023';
  end if;

  update public.stores
     set tagline = case when p_details ? 'tagline' then nullif(btrim(p_details->>'tagline'),'') else tagline end,
         whatsapp_number = case when p_details ? 'whatsapp_number' then nullif(btrim(p_details->>'whatsapp_number'),'') else whatsapp_number end,
         logo_url = case when p_details ? 'logo_url' then nullif(btrim(p_details->>'logo_url'),'') else logo_url end,
         currency = case when p_details ? 'currency' then upper(p_details->>'currency') else currency end
   where id = p_store_id;

  if p_copy_container is not null and p_copy <> '{}'::jsonb then
    select theme into v_theme_text from public.stores where id = p_store_id for update;
    if v_theme_text is not null and left(btrim(v_theme_text),1) = '{' then
      begin v_theme := v_theme_text::jsonb;
      exception when others then v_theme := '{}'::jsonb;
      end;
    else
      v_theme := jsonb_build_object('preset', coalesce(v_theme_text,''));
    end if;
    v_existing_copy := coalesce(v_theme->p_copy_container, '{}'::jsonb);
    if jsonb_typeof(v_existing_copy) = 'string' then
      begin v_existing_copy := (v_existing_copy #>> '{}')::jsonb;
      exception when others then v_existing_copy := '{}'::jsonb;
      end;
    end if;
    if jsonb_typeof(v_existing_copy) <> 'object' then v_existing_copy := '{}'::jsonb; end if;
    -- parsePalette() preserves string-valued theme keys, so store nested copy as JSON text.
    v_theme := jsonb_set(v_theme, array[p_copy_container],
      to_jsonb((v_existing_copy || p_copy)::text), true);
    update public.stores set theme = v_theme::text where id = p_store_id;
  end if;
end;
$fn$;

revoke all on function public.vendor_update_store_content(uuid,jsonb,text,jsonb) from public, anon;
grant execute on function public.vendor_update_store_content(uuid,jsonb,text,jsonb) to authenticated, service_role;
