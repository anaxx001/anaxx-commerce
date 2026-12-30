-- Referral commission payouts are only allowed after the full agreed project fee
-- has been received and verified in the same currency as the project.
create or replace function public.record_referral_payout(
  p_lead_id uuid,
  p_payment_reference text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path to public, pg_temp
as $function$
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
$function$;
