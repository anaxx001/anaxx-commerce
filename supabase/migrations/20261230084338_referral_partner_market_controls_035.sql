alter table public.referrers add column if not exists is_founding_partner boolean not null default false;

create or replace function public.enforce_referral_country_code()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_country text; v_required boolean := tg_table_name in ('referral_applications','referrers','referral_partner_payout_profiles');
begin
 v_country:=upper(btrim(coalesce(new.country,'')));
 if v_country='' then
  if v_required then raise exception 'Select a supported country: Nigeria, Kenya, Ghana, UAE or Saudi Arabia.'; end if;
  new.country:=null; return new;
 end if;
 if v_country not in ('NG','KE','GH','AE','SA') then raise exception 'Unsupported country. Choose Nigeria, Kenya, Ghana, UAE or Saudi Arabia.'; end if;
 new.country:=v_country; return new;
end; $$;

drop trigger if exists referral_applications_country_guard on public.referral_applications;
create trigger referral_applications_country_guard before insert or update of country on public.referral_applications for each row execute function public.enforce_referral_country_code();
drop trigger if exists referrers_country_guard on public.referrers;
create trigger referrers_country_guard before insert or update of country on public.referrers for each row execute function public.enforce_referral_country_code();
drop trigger if exists referral_leads_country_guard on public.referral_leads;
create trigger referral_leads_country_guard before insert or update of country on public.referral_leads for each row execute function public.enforce_referral_country_code();
drop trigger if exists referral_payout_profiles_country_guard on public.referral_partner_payout_profiles;
create trigger referral_payout_profiles_country_guard before insert or update of country on public.referral_partner_payout_profiles for each row execute function public.enforce_referral_country_code();

create or replace function public.enforce_referral_currency_code()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_currency text;
begin
 v_currency:=upper(btrim(coalesce(new.currency,'')));
 if v_currency not in ('NGN','KES','GHS','AED','SAR','USD','EUR') then raise exception 'Unsupported currency. Choose NGN, KES, GHS, AED, SAR, USD or EUR.'; end if;
 new.currency:=v_currency; return new;
end; $$;

alter table public.referral_leads drop constraint if exists referral_leads_currency_check;
alter table public.referral_leads add constraint referral_leads_currency_check check(currency in ('NGN','KES','GHS','AED','SAR','USD','EUR'));
alter table public.referral_partner_payout_profiles drop constraint if exists referral_partner_payout_profiles_currency_check;
alter table public.referral_partner_payout_profiles add constraint referral_partner_payout_profiles_currency_check check(currency in ('NGN','KES','GHS','AED','SAR','USD','EUR'));
alter table public.referral_client_payments drop constraint if exists referral_client_payments_currency_check;
alter table public.referral_client_payments add constraint referral_client_payments_currency_check check(currency in ('NGN','KES','GHS','AED','SAR','USD','EUR'));
drop trigger if exists referral_leads_currency_guard on public.referral_leads;
create trigger referral_leads_currency_guard before insert or update of currency on public.referral_leads for each row execute function public.enforce_referral_currency_code();
drop trigger if exists referral_payout_profiles_currency_guard on public.referral_partner_payout_profiles;
create trigger referral_payout_profiles_currency_guard before insert or update of currency on public.referral_partner_payout_profiles for each row execute function public.enforce_referral_currency_code();
drop trigger if exists referral_client_payments_currency_guard on public.referral_client_payments;
create trigger referral_client_payments_currency_guard before insert or update of currency on public.referral_client_payments for each row execute function public.enforce_referral_currency_code();

create or replace function public.enforce_referral_founding_allocation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_limit integer; v_count integer;
begin
 if new.commission_rate < 0.30 and new.is_founding_partner then new.is_founding_partner:=false; end if;
 if new.is_founding_partner and new.status in ('active','paused') then
  select coalesce(founding_partner_limit,10) into v_limit from public.referral_programme_settings where id=1;
  v_limit:=coalesce(v_limit,10);
  select count(*) into v_count from public.referrers where is_founding_partner is true and status in ('active','paused') and id is distinct from new.id;
  if v_count>=v_limit then raise exception 'The founding-partner allocation is full. Increase the limit or approve this applicant as a standard partner.'; end if;
 end if;
 return new;
end; $$;
drop trigger if exists referrers_founding_allocation_guard on public.referrers;
create trigger referrers_founding_allocation_guard before insert or update of is_founding_partner,commission_rate,status on public.referrers for each row execute function public.enforce_referral_founding_allocation();

create or replace function public.referral_partner_save_payout_profile(p_token_hash text,p_payload jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_id uuid; v_method text; v_currency text; v_country text; v_bank_code text; v_swift text;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 v_method:=p_payload->>'payout_method'; v_currency:=upper(btrim(coalesce(p_payload->>'currency','')));
 v_country:=upper(btrim(coalesce(p_payload->>'country','')));
 v_bank_code:=nullif(btrim(p_payload->>'bank_code'),''); v_swift:=nullif(btrim(p_payload->>'swift_bic'),'');
 if v_method not in ('bank','mobile_money','payment_platform') or v_country not in ('NG','KE','GH','AE','SA')
  or v_currency not in ('NGN','KES','GHS','AED','SAR','USD','EUR')
  or length(btrim(coalesce(p_payload->>'provider_name',''))) not between 2 and 120
  or length(btrim(coalesce(p_payload->>'account_holder_name',''))) not between 2 and 160
  or length(btrim(coalesce(p_payload->>'account_identifier',''))) not between 4 and 120
  or length(coalesce(p_payload->>'additional_instructions',''))>500
  or (v_method<>'bank' and (v_bank_code is not null or v_swift is not null)) then
  raise exception 'Choose a supported country and currency, complete the required payout details, and use bank codes only for bank transfers.';
 end if;
 insert into public.referral_partner_payout_profiles(referrer_id,country,payout_method,provider_name,account_holder_name,account_identifier,currency,bank_code,swift_bic,additional_instructions,updated_at)
 values(v_id,v_country,v_method,btrim(p_payload->>'provider_name'),btrim(p_payload->>'account_holder_name'),btrim(p_payload->>'account_identifier'),v_currency,case when v_method='bank' then v_bank_code else null end,case when v_method='bank' then v_swift else null end,nullif(btrim(p_payload->>'additional_instructions'),''),now())
 on conflict(referrer_id) do update set country=excluded.country,payout_method=excluded.payout_method,provider_name=excluded.provider_name,account_holder_name=excluded.account_holder_name,account_identifier=excluded.account_identifier,currency=excluded.currency,bank_code=excluded.bank_code,swift_bic=excluded.swift_bic,additional_instructions=excluded.additional_instructions,updated_at=now();
 return true;
end; $function$;

create or replace function public.referral_partner_submit_lead(p_token_hash text,p_payload jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_id uuid; v_partner record; v_lead_id uuid; v_country text;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 select * into v_partner from public.referrers where id=v_id;
 if v_partner.status<>'active' then raise exception 'Your partner account is paused. Contact Partner Relations before submitting new referrals.'; end if;
 if coalesce((p_payload->>'contact_permission_confirmed')::boolean,false) is not true then raise exception 'Confirm that the business contact has agreed to be contacted before submitting this introduction.'; end if;
 v_country:=upper(btrim(coalesce(p_payload->>'country','')));
 if length(btrim(coalesce(p_payload->>'business_name',''))) not between 2 and 160 or length(btrim(coalesce(p_payload->>'contact_name',''))) not between 2 and 120
  or length(coalesce(p_payload->>'email',''))>180 or length(coalesce(p_payload->>'whatsapp',''))>40 or length(coalesce(p_payload->>'website',''))>500 or length(coalesce(p_payload->>'notes',''))>1200
  or (v_country<>'' and v_country not in ('NG','KE','GH','AE','SA')) then raise exception 'Enter valid referral details and choose a supported country when providing one.'; end if;
 insert into public.referral_leads(referral_code,contact_name,business_name,email,whatsapp,website,country,notes,contact_permission_confirmed,contact_permission_confirmed_at)
 values(v_partner.referral_code,btrim(p_payload->>'contact_name'),btrim(p_payload->>'business_name'),nullif(lower(btrim(p_payload->>'email')),''),nullif(btrim(p_payload->>'whatsapp'),''),nullif(btrim(p_payload->>'website'),''),nullif(v_country,''),nullif(btrim(p_payload->>'notes'),''),true,now())
 returning id into v_lead_id;
 return v_lead_id;
end; $function$;
