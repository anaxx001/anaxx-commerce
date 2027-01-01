-- Keep individual affiliate payout timing unset until separately confirmed.
-- This programme does not inherit the Business Referral Partner Programme's payout deadline.
create or replace function public.referral_partner_request_payout(p_token_hash text, p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_referrer_id uuid;
  v_partner public.referrers%rowtype;
  v_lead public.referral_leads%rowtype;
  v_verified_total numeric(14,2);
  v_request_id uuid;
begin
  v_referrer_id := public.lookup_referrer_portal_partner(p_token_hash);
  if v_referrer_id is null then
    raise exception 'This partner link is invalid, expired or revoked.';
  end if;

  select * into v_partner from public.referrers where id = v_referrer_id;
  select * into v_lead
  from public.referral_leads
  where id = p_lead_id and referral_code = v_partner.referral_code
  for update;

  if not found then
    raise exception 'The referral could not be found in your account.';
  end if;
  if v_lead.status <> 'converted' or v_lead.commission_status <> 'approved'
     or v_lead.commission_amount <= 0 or v_lead.agreed_project_fee <= 0 then
    raise exception 'This commission is not yet approved and eligible for payout.';
  end if;
  if not exists (
    select 1 from public.referral_partner_payout_profiles
    where referrer_id = v_referrer_id
  ) then
    raise exception 'Register your payout details before requesting a withdrawal.';
  end if;

  select coalesce(sum(amount), 0) into v_verified_total
  from public.referral_client_payments
  where lead_id = v_lead.id
    and verification_status = 'verified'
    and currency = v_lead.currency;

  if v_verified_total < v_lead.agreed_project_fee then
    raise exception 'The full agreed project fee must be received and verified before withdrawal.';
  end if;
  if exists (select 1 from public.referral_payouts where lead_id = v_lead.id) then
    raise exception 'This commission has already been paid.';
  end if;
  if exists (
    select 1 from public.referral_payout_requests
    where lead_id = v_lead.id and status in ('submitted','approved')
  ) then
    raise exception 'A payout request for this commission is already being processed.';
  end if;

  insert into public.referral_payout_requests(lead_id, referrer_id, amount, currency)
  values (v_lead.id, v_referrer_id, v_lead.commission_amount, v_lead.currency)
  returning id into v_request_id;

  return v_request_id;
end;
$function$;