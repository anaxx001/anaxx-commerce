-- Add a generic supported payment-platform payout route for partners outside direct bank/mobile-money corridors.
alter table public.referral_partner_payout_profiles drop constraint if exists referral_partner_payout_profiles_payout_method_check;
alter table public.referral_partner_payout_profiles add constraint referral_partner_payout_profiles_payout_method_check check (payout_method in ('bank','mobile_money','payment_platform'));
create or replace function public.referral_partner_save_payout_profile(p_token_hash text,p_payload jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_method text; v_currency text;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 v_method:=p_payload->>'payout_method'; v_currency:=upper(btrim(coalesce(p_payload->>'currency','')));
 if v_method not in ('bank','mobile_money','payment_platform') or length(btrim(coalesce(p_payload->>'country',''))) not between 2 and 80 or length(btrim(coalesce(p_payload->>'provider_name',''))) not between 2 and 120 or length(btrim(coalesce(p_payload->>'account_holder_name',''))) not between 2 and 160 or length(btrim(coalesce(p_payload->>'account_identifier',''))) not between 4 and 120 or length(coalesce(p_payload->>'bank_code',''))>80 or length(coalesce(p_payload->>'swift_bic',''))>20 or length(coalesce(p_payload->>'additional_instructions',''))>500 or v_currency !~ '^[A-Z]{3}$' then raise exception 'Complete all required payout details with valid lengths and a three-letter currency code.'; end if;
 insert into public.referral_partner_payout_profiles(referrer_id,country,payout_method,provider_name,account_holder_name,account_identifier,currency,bank_code,swift_bic,additional_instructions,updated_at)
 values(v_id,btrim(p_payload->>'country'),v_method,btrim(p_payload->>'provider_name'),btrim(p_payload->>'account_holder_name'),btrim(p_payload->>'account_identifier'),v_currency,nullif(btrim(p_payload->>'bank_code'),''),nullif(btrim(p_payload->>'swift_bic'),''),nullif(btrim(p_payload->>'additional_instructions'),''),now())
 on conflict(referrer_id) do update set country=excluded.country,payout_method=excluded.payout_method,provider_name=excluded.provider_name,account_holder_name=excluded.account_holder_name,account_identifier=excluded.account_identifier,currency=excluded.currency,bank_code=excluded.bank_code,swift_bic=excluded.swift_bic,additional_instructions=excluded.additional_instructions,updated_at=now();
 return true;
end;
$$;
revoke all on function public.referral_partner_save_payout_profile(text,jsonb) from public;
grant execute on function public.referral_partner_save_payout_profile(text,jsonb) to anon,authenticated;
