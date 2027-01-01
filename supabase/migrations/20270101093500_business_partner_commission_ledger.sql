alter table public.business_partner_client_payments
  add column if not exists tax_amount numeric(14,2) not null default 0,
  add column if not exists pass_through_amount numeric(14,2) not null default 0;

alter table public.business_partner_client_payments
  drop constraint if exists business_partner_client_payments_deductions_check;
alter table public.business_partner_client_payments
  add constraint business_partner_client_payments_deductions_check
  check (
    tax_amount >= 0
    and pass_through_amount >= 0
    and tax_amount + pass_through_amount <= amount
  );

alter table public.business_partner_projects
  drop constraint if exists business_partner_projects_commission_status_check;
alter table public.business_partner_projects
  add constraint business_partner_projects_commission_status_check
  check (commission_status in ('not_eligible','held','pending','approved','paid','cancelled','adjusted'));

create table if not exists public.business_partner_commission_ledger (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.business_partners(id) on delete restrict,
  referral_id uuid not null references public.business_partner_referrals(id) on delete restrict,
  project_id uuid references public.business_partner_projects(id) on delete restrict,
  client_payment_id uuid not null unique references public.business_partner_client_payments(id) on delete restrict,
  currency text not null check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR')),
  payment_amount numeric(14,2) not null check (payment_amount > 0),
  tax_amount numeric(14,2) not null default 0 check (tax_amount >= 0),
  pass_through_amount numeric(14,2) not null default 0 check (pass_through_amount >= 0),
  eligible_revenue numeric(14,2) not null check (eligible_revenue >= 0),
  commission_rate numeric(5,4) not null check (commission_rate > 0 and commission_rate <= 0.35),
  commission_amount numeric(14,2) not null check (commission_amount >= 0),
  status text not null default 'held'
    check (status in ('held','pending','approved','paid','cancelled','adjusted')),
  created_at timestamptz not null default now(),
  earned_at timestamptz,
  paid_at timestamptz
);

create index if not exists business_partner_commission_ledger_partner_idx
  on public.business_partner_commission_ledger(partner_id, created_at desc);
create index if not exists business_partner_commission_ledger_referral_idx
  on public.business_partner_commission_ledger(referral_id, project_id);

alter table public.business_partner_commission_ledger enable row level security;
revoke all on public.business_partner_commission_ledger from anon;
grant select, insert, update, delete on public.business_partner_commission_ledger to authenticated;
drop policy if exists "business partner commission ledger admin manage" on public.business_partner_commission_ledger;
create policy "business partner commission ledger admin manage"
on public.business_partner_commission_ledger
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create or replace function public.guard_business_partner_payment_financial_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
begin
  if new.tax_amount < 0 or new.pass_through_amount < 0
     or new.tax_amount + new.pass_through_amount > new.amount then
    raise exception 'Tax and pass-through deductions must be non-negative and cannot exceed the payment amount.';
  end if;
  if tg_op = 'UPDATE' and old.verification_status = 'verified' then
    if new.verification_status <> 'verified'
       or new.amount is distinct from old.amount
       or new.tax_amount is distinct from old.tax_amount
       or new.pass_through_amount is distinct from old.pass_through_amount
       or new.currency is distinct from old.currency
       or new.project_id is distinct from old.project_id
       or new.referral_id is distinct from old.referral_id then
      raise exception 'Verified payment details are locked. Record a documented refund or adjustment instead.';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists business_partner_payment_financial_guard on public.business_partner_client_payments;
create trigger business_partner_payment_financial_guard
before insert or update on public.business_partner_client_payments
for each row execute function public.guard_business_partner_payment_financial_fields();

create or replace function public.process_business_partner_commission_payment()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  v_partner_id uuid;
  v_ref_status text;
  v_ref_fee numeric(14,2);
  v_ref_currency text;
  v_rate numeric(5,4);
  v_fee numeric(14,2);
  v_verified numeric(14,2);
  v_commission numeric(14,2);
  v_eligible numeric(14,2);
  v_project_status text;
begin
  if new.verification_status <> 'verified' then
    return new;
  end if;

  select partner_id,status,agreed_project_fee,currency,commission_rate
    into v_partner_id,v_ref_status,v_ref_fee,v_ref_currency,v_rate
  from public.business_partner_referrals
  where id=new.referral_id;
  if not found then
    raise exception 'The original business referral was not found.';
  end if;
  if v_ref_status <> 'converted' or v_ref_fee <= 0 then
    raise exception 'Mark the referral converted and record its agreed project fee before verifying client payment.';
  end if;

  if new.project_id is null then
    v_fee := v_ref_fee;
    if new.currency <> v_ref_currency then
      raise exception 'The payment currency must match the original referral project currency.';
    end if;
    if exists (
      select 1 from public.business_partner_referrals
      where id=new.referral_id and commission_status='paid'
    ) then
      raise exception 'The original project commission has already been paid. Record further work as an additional project.';
    end if;
  else
    select agreed_project_fee,currency,commission_rate,status
      into v_fee,v_ref_currency,v_rate,v_project_status
    from public.business_partner_projects
    where id=new.project_id and referral_id=new.referral_id;
    if not found then
      raise exception 'The selected additional project does not belong to this referral.';
    end if;
    if v_project_status='cancelled' then
      raise exception 'Payment cannot be verified against a cancelled project.';
    end if;
    if new.currency <> v_ref_currency then
      raise exception 'The payment currency must match the additional project currency.';
    end if;
    if exists (
      select 1 from public.business_partner_projects
      where id=new.project_id and commission_status='paid'
    ) then
      raise exception 'This project commission has already been paid.';
    end if;
  end if;

  v_eligible := new.amount - new.tax_amount - new.pass_through_amount;

  insert into public.business_partner_commission_ledger(
    partner_id,referral_id,project_id,client_payment_id,currency,
    payment_amount,tax_amount,pass_through_amount,eligible_revenue,
    commission_rate,commission_amount,status
  ) values (
    v_partner_id,new.referral_id,new.project_id,new.id,new.currency,
    new.amount,new.tax_amount,new.pass_through_amount,v_eligible,
    v_rate,round(v_eligible*v_rate,2),'held'
  )
  on conflict (client_payment_id) do update set
    payment_amount=excluded.payment_amount,
    tax_amount=excluded.tax_amount,
    pass_through_amount=excluded.pass_through_amount,
    eligible_revenue=excluded.eligible_revenue,
    commission_rate=excluded.commission_rate,
    commission_amount=excluded.commission_amount;

  if new.project_id is null then
    select coalesce(sum(amount),0) into v_verified
    from public.business_partner_client_payments
    where referral_id=new.referral_id and project_id is null
      and verification_status='verified' and currency=new.currency;
    if v_verified >= v_fee then
      update public.business_partner_commission_ledger
      set status='pending',earned_at=coalesce(earned_at,now())
      where referral_id=new.referral_id and project_id is null and status='held';
      select coalesce(sum(commission_amount),0) into v_commission
      from public.business_partner_commission_ledger
      where referral_id=new.referral_id and project_id is null and status in ('pending','approved','paid');
      update public.business_partner_referrals
      set commission_amount=v_commission,commission_status='pending'
      where id=new.referral_id and commission_status<>'paid';
    else
      update public.business_partner_commission_ledger
      set status='held'
      where referral_id=new.referral_id and project_id is null and status='pending';
      update public.business_partner_referrals
      set commission_amount=0,commission_status='held'
      where id=new.referral_id and commission_status not in ('approved','paid');
    end if;
  else
    select coalesce(sum(amount),0) into v_verified
    from public.business_partner_client_payments
    where referral_id=new.referral_id and project_id=new.project_id
      and verification_status='verified' and currency=new.currency;
    if v_verified >= v_fee then
      update public.business_partner_commission_ledger
      set status='pending',earned_at=coalesce(earned_at,now())
      where referral_id=new.referral_id and project_id=new.project_id and status='held';
      select coalesce(sum(commission_amount),0) into v_commission
      from public.business_partner_commission_ledger
      where referral_id=new.referral_id and project_id=new.project_id and status in ('pending','approved','paid');
      update public.business_partner_projects
      set commission_amount=v_commission,commission_status='pending'
      where id=new.project_id and commission_status<>'paid';
    else
      update public.business_partner_commission_ledger
      set status='held'
      where referral_id=new.referral_id and project_id=new.project_id and status='pending';
      update public.business_partner_projects
      set commission_amount=0,commission_status='held'
      where id=new.project_id and commission_status not in ('approved','paid');
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists business_partner_commission_payment_process on public.business_partner_client_payments;
create trigger business_partner_commission_payment_process
after insert or update of verification_status
on public.business_partner_client_payments
for each row execute function public.process_business_partner_commission_payment();
