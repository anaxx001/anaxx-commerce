-- These operations are already protected by authenticated grants and admin-only RLS
-- policies on every table they touch. Run them as the caller, not as the function owner.
CREATE OR REPLACE FUNCTION public.admin_approve_business_partner_application(p_application_id uuid, p_partner_code text, p_tier text DEFAULT NULL::text, p_commission_rate numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_app public.business_partner_applications%rowtype; v_partner_id uuid; v_tier text; v_rate numeric(5,4); v_sequence integer;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_partner_code is null or p_partner_code !~ '^AXB[A-Z0-9]{8}$' then raise exception 'A valid unique business partner code is required.'; end if;
  perform pg_advisory_xact_lock(hashtext('anaxx_business_partner_founding_allocation'));
  select * into v_app from public.business_partner_applications where id=p_application_id for update;
  if not found then raise exception 'Business partner application not found.'; end if;
  if v_app.status not in ('pending','submitted','under_review') then raise exception 'Only pending or actively reviewed applications can be approved.'; end if;
  if exists(select 1 from public.business_partners where application_id=p_application_id) then raise exception 'This application has already been approved.'; end if;
  if p_tier is null then
    select coalesce(max(founding_sequence),0)+1 into v_sequence from public.business_partners where founding_sequence is not null;
    if v_sequence<=10 then v_tier:='founding'; v_rate:=0.30;
    else v_tier:='standard'; v_rate:=0.25; v_sequence:=null; end if;
  elsif p_tier='strategic' then
    if p_commission_rate is null or p_commission_rate<=0 or p_commission_rate>0.35 then raise exception 'A strategic partner rate must be greater than 0 percent and no more than 35 percent.'; end if;
    v_tier:='strategic'; v_rate:=p_commission_rate; v_sequence:=null;
  else raise exception 'Approval tier must be automatic or strategic.'; end if;
  insert into public.business_partners(
    application_id,company_name,contact_name,email,whatsapp,country,partner_code,commission_rate,commission_tier,founding_sequence,status,
    agreement_version,agreement_accepted_at,agreement_text_snapshot,agreement_signature,approved_at,activated_at
  ) values (
    v_app.id,v_app.company_name,v_app.contact_name,v_app.email,v_app.whatsapp,v_app.country,p_partner_code,v_rate,v_tier,v_sequence,'active',
    v_app.agreement_version,v_app.agreement_accepted_at,v_app.agreement_text_snapshot,v_app.agreement_signature,now(),now()
  ) returning id into v_partner_id;
  update public.business_partner_applications set status='approved',reviewed_at=now() where id=p_application_id;
  return jsonb_build_object('partner_id',v_partner_id,'commission_tier',v_tier,'commission_rate',v_rate,'founding_sequence',v_sequence);
end; $function$
;

CREATE OR REPLACE FUNCTION public.admin_issue_referrer_portal_token(p_referrer_id uuid, p_token_hash text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_expiry timestamptz;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid portal token hash.'; end if;
  if not exists(select 1 from public.referrers where id=p_referrer_id and status in ('active','paused')) then
    raise exception 'Only active or paused partners can receive portal access.';
  end if;
  update public.referrer_portal_tokens set revoked_at=now()
    where referrer_id=p_referrer_id and revoked_at is null;
  insert into public.referrer_portal_tokens(referrer_id,token_hash)
    values(p_referrer_id,lower(p_token_hash)) returning expires_at into v_expiry;
  return v_expiry;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.record_referral_payout(p_lead_id uuid, p_payment_reference text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_lead public.referral_leads%rowtype;
  v_payout_id uuid;
  v_verified_total numeric(14,2);
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  select * into v_lead
  from public.referral_leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Referral lead not found.';
  end if;

  if v_lead.status <> 'converted' or v_lead.commission_status <> 'approved' then
    raise exception 'Only approved commissions on converted clients can be paid.';
  end if;

  if coalesce(v_lead.agreed_project_fee, 0) <= 0 then
    raise exception 'An agreed project fee is required before commission can be paid.';
  end if;

  select coalesce(sum(amount), 0)
  into v_verified_total
  from public.referral_client_payments
  where lead_id = v_lead.id
    and verification_status = 'verified'
    and currency = v_lead.currency;

  if v_verified_total < v_lead.agreed_project_fee then
    raise exception 'Commission cannot be paid until the full agreed project fee has been received and verified.';
  end if;

  if v_lead.commission_amount <= 0 then
    raise exception 'Commission amount must be greater than zero.';
  end if;

  insert into public.referral_payouts(lead_id, amount, currency, payment_reference, notes)
  values (
    v_lead.id,
    v_lead.commission_amount,
    v_lead.currency,
    nullif(btrim(p_payment_reference), ''),
    nullif(btrim(p_notes), '')
  )
  returning id into v_payout_id;

  update public.referral_leads
  set commission_status = 'paid'
  where id = v_lead.id;

  return v_payout_id;
end;
$function$
;
