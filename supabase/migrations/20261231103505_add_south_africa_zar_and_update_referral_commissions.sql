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
  if v_country not in ('NG','KE','GH','AE','SA','ZA') then
    raise exception 'Unsupported country. Choose Nigeria, Kenya, Ghana, UAE, Saudi Arabia or South Africa.';
  end if;
  new.country := v_country;
  return new;
end;
$$;

create or replace function public.enforce_referral_currency_code()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare
  v_currency text;
begin
  v_currency := upper(btrim(coalesce(new.currency,'')));
  if v_currency not in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR') then
    raise exception 'Unsupported currency. Choose NGN, KES, GHS, AED, SAR, USD, EUR or ZAR.';
  end if;
  new.currency := v_currency;
  return new;
end;
$$;

alter table public.referral_leads drop constraint if exists referral_leads_currency_check;
alter table public.referral_leads add constraint referral_leads_currency_check
  check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR'));

alter table public.referral_partner_payout_profiles drop constraint if exists referral_partner_payout_profiles_currency_check;
alter table public.referral_partner_payout_profiles add constraint referral_partner_payout_profiles_currency_check
  check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR'));

alter table public.referral_client_payments drop constraint if exists referral_client_payments_currency_check;
alter table public.referral_client_payments add constraint referral_client_payments_currency_check
  check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR'));

update public.referral_agreement_versions set is_active=false where is_active=true;

insert into public.referral_agreement_versions(version,title,body,is_active)
select
  '2026-12-31-v1',
  title,
  replace(
    body,
    'The standard commission rate is 20% of the eligible project fee. A 30% founding-partner rate applies only where expressly confirmed by Anaxx Commerce at approval. The rate attached to an eligible referral is the rate recorded for the partner when the referral is accepted, subject to correction of an obvious administrative error before a client agreement is concluded.',
    'The standard commission rate is 25% of the eligible project fee. A 30% founding-partner rate applies only where expressly confirmed by Anaxx Commerce at approval and is subject to the founding-partner allocation. A strategic partner may be approved at up to 35% only where expressly agreed in writing by Anaxx Commerce. The rate attached to an eligible referral is the rate recorded for the partner when the referral is accepted, subject to correction of an obvious administrative error before a client agreement is concluded.'
  ),
  true
from public.referral_agreement_versions
where version='2026-12-30-v1';
