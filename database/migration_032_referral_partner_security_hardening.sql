-- Tighten trigger-function RPC exposure and validate partner-submitted field sizes.
revoke all on function public.enforce_referral_founding_limit() from public;
revoke all on function public.validate_referral_application_agreement() from public;
revoke all on function public.revoke_removed_referrer_portal_access() from public;
revoke all on function public.validate_referral_lead_code() from public;

-- Recreate the partner submission RPC with server-side size checks.
create or replace function public.referral_partner_submit_lead(p_token_hash text,p_payload jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_partner record; v_lead_id uuid;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 select * into v_partner from public.referrers where id=v_id;
 if v_partner.status<>'active' then raise exception 'Your partner account is paused. Contact Partner Relations before submitting new referrals.'; end if;
 if coalesce((p_payload->>'contact_permission_confirmed')::boolean,false) is not true then raise exception 'Confirm that the business contact has agreed to be contacted before submitting this introduction.'; end if;
 if length(btrim(coalesce(p_payload->>'business_name',''))) not between 2 and 160 or length(btrim(coalesce(p_payload->>'contact_name',''))) not between 2 and 120 or length(coalesce(p_payload->>'email',''))>180 or length(coalesce(p_payload->>'whatsapp',''))>40 or length(coalesce(p_payload->>'website',''))>500 or length(coalesce(p_payload->>'country',''))>80 or length(coalesce(p_payload->>'notes',''))>1200 then raise exception 'One or more referral fields exceed the permitted length or are incomplete.'; end if;
 insert into public.referral_leads(referral_code,contact_name,business_name,email,whatsapp,website,country,notes,contact_permission_confirmed,contact_permission_confirmed_at)
 values(v_partner.referral_code,btrim(p_payload->>'contact_name'),btrim(p_payload->>'business_name'),nullif(lower(btrim(p_payload->>'email')),''),nullif(btrim(p_payload->>'whatsapp'),''),nullif(btrim(p_payload->>'website'),''),nullif(btrim(p_payload->>'country'),''),nullif(btrim(p_payload->>'notes'),''),true,now()) returning id into v_lead_id;
 return v_lead_id;
end;
$$;
revoke all on function public.referral_partner_submit_lead(text,jsonb) from public;
grant execute on function public.referral_partner_submit_lead(text,jsonb) to anon,authenticated;

create or replace function public.referral_partner_save_payout_profile(p_token_hash text,p_payload jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_method text; v_currency text;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 v_method:=p_payload->>'payout_method'; v_currency:=upper(btrim(coalesce(p_payload->>'currency','')));
 if v_method not in ('bank','mobile_money') or length(btrim(coalesce(p_payload->>'country',''))) not between 2 and 80 or length(btrim(coalesce(p_payload->>'provider_name',''))) not between 2 and 120 or length(btrim(coalesce(p_payload->>'account_holder_name',''))) not between 2 and 160 or length(btrim(coalesce(p_payload->>'account_identifier',''))) not between 4 and 120 or length(coalesce(p_payload->>'bank_code',''))>80 or length(coalesce(p_payload->>'swift_bic',''))>20 or length(coalesce(p_payload->>'additional_instructions',''))>500 or v_currency !~ '^[A-Z]{3}$' then raise exception 'Complete all required payout details with valid lengths and a three-letter currency code.'; end if;
 insert into public.referral_partner_payout_profiles(referrer_id,country,payout_method,provider_name,account_holder_name,account_identifier,currency,bank_code,swift_bic,additional_instructions,updated_at)
 values(v_id,btrim(p_payload->>'country'),v_method,btrim(p_payload->>'provider_name'),btrim(p_payload->>'account_holder_name'),btrim(p_payload->>'account_identifier'),v_currency,nullif(btrim(p_payload->>'bank_code'),''),nullif(btrim(p_payload->>'swift_bic'),''),nullif(btrim(p_payload->>'additional_instructions'),''),now())
 on conflict(referrer_id) do update set country=excluded.country,payout_method=excluded.payout_method,provider_name=excluded.provider_name,account_holder_name=excluded.account_holder_name,account_identifier=excluded.account_identifier,currency=excluded.currency,bank_code=excluded.bank_code,swift_bic=excluded.swift_bic,additional_instructions=excluded.additional_instructions,updated_at=now();
 return true;
end;
$$;
revoke all on function public.referral_partner_save_payout_profile(text,jsonb) from public;
grant execute on function public.referral_partner_save_payout_profile(text,jsonb) to anon,authenticated;

update public.referral_programme_settings set commission_message_template='Hello {{name}}, your referral commission of {{amount}} {{currency}} {{status}}.'
where id=1 and commission_message_template='Hello {{name}}, your referral commission of {{amount}} {{currency}} is now {{status}}. Please contact Partner Relations if you have any questions.';
