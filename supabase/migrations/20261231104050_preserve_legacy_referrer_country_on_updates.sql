create or replace function public.enforce_referral_country_code()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare
  v_country text;
  v_required boolean := tg_table_name in ('referral_applications','referrers','referral_partner_payout_profiles');
begin
  v_country := upper(btrim(coalesce(new.country,'')));
  if v_country = '' then
    if v_required then
      raise exception 'Select a supported country: Nigeria, Kenya, Ghana, UAE, Saudi Arabia or South Africa.';
    end if;
    new.country := null;
    return new;
  end if;
  if tg_table_name='referrers' and tg_op='UPDATE' and upper(btrim(coalesce(old.country,'')))=v_country then
    new.country := v_country;
    return new;
  end if;
  if v_country not in ('NG','KE','GH','AE','SA','ZA') then
    raise exception 'Unsupported country. Choose Nigeria, Kenya, Ghana, UAE, Saudi Arabia or South Africa.';
  end if;
  new.country := v_country;
  return new;
end;
$$;
