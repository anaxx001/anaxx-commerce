alter table public.business_partner_payouts
  add column if not exists project_id uuid references public.business_partner_projects(id) on delete restrict;

create or replace function public.record_business_partner_payout(
  p_referral_id uuid,
  p_payment_reference text default null,
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  v_ref public.business_partner_referrals%rowtype;
  v_payout uuid;
  v_verified numeric(14,2);
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  select * into v_ref
  from public.business_partner_referrals
  where id=p_referral_id
  for update;

  if not found then
    raise exception 'Business partner referral not found.';
  end if;
  if v_ref.status<>'converted' or v_ref.commission_status<>'approved' then
    raise exception 'Only approved commissions on converted clients can be paid.';
  end if;
  if coalesce(v_ref.agreed_project_fee,0)<=0 then
    raise exception 'An agreed project fee is required.';
  end if;

  select coalesce(sum(amount),0) into v_verified
  from public.business_partner_client_payments
  where referral_id=v_ref.id and project_id is null
    and verification_status='verified' and currency=v_ref.currency;

  if v_verified<v_ref.agreed_project_fee then
    raise exception 'Commission cannot be paid until the full agreed project fee has been received and verified.';
  end if;
  if v_ref.commission_amount<=0 then
    raise exception 'Commission amount must be greater than zero.';
  end if;

  insert into public.business_partner_payouts(referral_id,project_id,amount,currency,payment_reference,notes)
  values(v_ref.id,null,v_ref.commission_amount,v_ref.currency,
    nullif(btrim(p_payment_reference),''),nullif(btrim(p_notes),''))
  returning id into v_payout;

  update public.business_partner_commission_ledger
  set status='paid',paid_at=now()
  where referral_id=v_ref.id and project_id is null and status='approved';

  update public.business_partner_referrals
  set commission_status='paid'
  where id=v_ref.id;

  return v_payout;
end;
$function$;

create or replace function public.record_business_partner_project_payout(
  p_project_id uuid,
  p_payment_reference text default null,
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  v_project public.business_partner_projects%rowtype;
  v_ref public.business_partner_referrals%rowtype;
  v_payout uuid;
  v_verified numeric(14,2);
  v_commission numeric(14,2);
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  select * into v_project
  from public.business_partner_projects
  where id=p_project_id
  for update;
  if not found then
    raise exception 'Additional business partner project not found.';
  end if;
  if v_project.commission_status<>'approved' or v_project.commission_amount<=0 then
    raise exception 'Only approved additional project commissions can be paid.';
  end if;

  select * into v_ref
  from public.business_partner_referrals
  where id=v_project.referral_id
  for update;
  if not found then
    raise exception 'The original business referral was not found.';
  end if;

  select coalesce(sum(amount),0) into v_verified
  from public.business_partner_client_payments
  where referral_id=v_project.referral_id and project_id=v_project.id
    and verification_status='verified' and currency=v_project.currency;
  if v_verified<v_project.agreed_project_fee then
    raise exception 'Commission cannot be paid until the full additional project fee has been received and verified.';
  end if;

  select coalesce(sum(commission_amount),0) into v_commission
  from public.business_partner_commission_ledger
  where project_id=v_project.id and status='approved';
  if v_commission<=0 or round(v_commission,2)<>round(v_project.commission_amount,2) then
    raise exception 'Approved commission ledger does not match the project commission amount.';
  end if;

  insert into public.business_partner_payouts(referral_id,project_id,amount,currency,payment_reference,notes)
  values(v_project.referral_id,v_project.id,v_commission,v_project.currency,
    nullif(btrim(p_payment_reference),''),nullif(btrim(p_notes),''))
  returning id into v_payout;

  update public.business_partner_commission_ledger
  set status='paid',paid_at=now()
  where project_id=v_project.id and status='approved';

  update public.business_partner_projects
  set commission_status='paid'
  where id=v_project.id;

  return v_payout;
end;
$function$;

revoke all on function public.record_business_partner_project_payout(uuid,text,text) from public, anon;
grant execute on function public.record_business_partner_project_payout(uuid,text,text) to authenticated;
