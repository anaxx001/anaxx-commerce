alter table public.business_partner_referrals
  add column if not exists accepted_at timestamptz;

update public.business_partner_referrals
set accepted_at = created_at
where accepted_at is null
  and status in ('contacted','qualified','converted');

create or replace function public.set_business_partner_referral_accepted_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
begin
  if new.accepted_at is null
     and new.status in ('contacted','qualified','converted')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    new.accepted_at := now();
  end if;
  return new;
end;
$function$;

drop trigger if exists business_partner_referral_acceptance_stamp on public.business_partner_referrals;
create trigger business_partner_referral_acceptance_stamp
before insert or update of status on public.business_partner_referrals
for each row execute function public.set_business_partner_referral_accepted_at();

create table if not exists public.business_partner_projects (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.business_partner_referrals(id) on delete restrict,
  project_name text not null check (length(btrim(project_name)) between 2 and 180),
  project_type text,
  agreed_project_fee numeric(14,2) not null check (agreed_project_fee > 0),
  currency text not null check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR')),
  commission_rate numeric(5,4) not null check (commission_rate > 0 and commission_rate <= 0.35),
  commission_amount numeric(14,2) not null default 0 check (commission_amount >= 0),
  commission_status text not null default 'not_eligible'
    check (commission_status in ('not_eligible','pending','approved','paid','cancelled','adjusted')),
  status text not null default 'proposed'
    check (status in ('proposed','active','completed','cancelled')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create index if not exists business_partner_projects_referral_created_idx
  on public.business_partner_projects(referral_id, created_at desc);

alter table public.business_partner_projects enable row level security;
revoke all on public.business_partner_projects from anon;
grant select, insert, update, delete on public.business_partner_projects to authenticated;

drop policy if exists "business partner projects admin manage" on public.business_partner_projects;
create policy "business partner projects admin manage"
on public.business_partner_projects
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

alter table public.business_partner_client_payments
  add column if not exists project_id uuid references public.business_partner_projects(id) on delete restrict;

create or replace function public.guard_business_partner_project_payment_link()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare v_project record;
begin
  if new.project_id is not null then
    select referral_id, currency into v_project
    from public.business_partner_projects where id = new.project_id;
    if not found then
      raise exception 'The selected business partner project does not exist.';
    end if;
    if v_project.referral_id <> new.referral_id then
      raise exception 'The project must belong to the selected referral.';
    end if;
    if v_project.currency <> new.currency then
      raise exception 'The payment currency must match the project currency.';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists business_partner_project_payment_link_guard on public.business_partner_client_payments;
create trigger business_partner_project_payment_link_guard
before insert or update of referral_id, project_id, currency
on public.business_partner_client_payments
for each row execute function public.guard_business_partner_project_payment_link();

create or replace function public.guard_business_partner_project_window()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare v_accepted_at timestamptz; v_referral_status text; v_rate numeric;
begin
  select accepted_at, status, commission_rate
    into v_accepted_at, v_referral_status, v_rate
  from public.business_partner_referrals
  where id = new.referral_id;
  if not found then
    raise exception 'The original business referral was not found.';
  end if;
  if tg_op = 'INSERT' then
    if v_accepted_at is null then
      raise exception 'Anaxx must accept the original referral before repeat projects can be recorded.';
    end if;
    if now() > v_accepted_at + interval '12 months' then
      raise exception 'The 12-month additional-project attribution window has expired.';
    end if;
    if v_referral_status = 'rejected' then
      raise exception 'Projects cannot be added to a rejected referral.';
    end if;
    new.commission_rate := v_rate;
  elsif new.referral_id is distinct from old.referral_id then
    raise exception 'A project cannot be reassigned to another referral.';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists business_partner_project_window_guard on public.business_partner_projects;
create trigger business_partner_project_window_guard
before insert or update on public.business_partner_projects
for each row execute function public.guard_business_partner_project_window();

create or replace function public.business_partner_portal_get(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_id uuid;
  v_partner record;
  v_profile record;
  v_referrals jsonb;
  v_projects jsonb;
  v_payouts jsonb;
begin
  v_id := public.lookup_business_partner_portal(p_token_hash);
  if v_id is null then
    raise exception 'This business partner link is invalid, expired or revoked.';
  end if;

  select id,company_name,contact_name,email,country,partner_code,commission_rate,commission_tier,founding_sequence,status
  into v_partner
  from public.business_partners
  where id=v_id;

  select country,payout_method,provider_name,account_holder_name,currency,updated_at
  into v_profile
  from public.business_partner_payout_profiles
  where partner_id=v_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'business_name',r.business_name,'contact_name',r.contact_name,'country',r.country,
    'status',r.status,'accepted_at',r.accepted_at,'project_fee',r.project_fee,
    'agreed_project_fee',r.agreed_project_fee,'currency',r.currency,
    'commission_rate',r.commission_rate,'commission_amount',r.commission_amount,
    'commission_status',r.commission_status,'created_at',r.created_at,'converted_at',r.converted_at
  ) order by r.created_at desc),'[]'::jsonb)
  into v_referrals
  from public.business_partner_referrals r
  where r.partner_id=v_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',pr.id,'referral_id',pr.referral_id,'project_name',pr.project_name,
    'project_type',pr.project_type,'agreed_project_fee',pr.agreed_project_fee,
    'currency',pr.currency,'commission_rate',pr.commission_rate,
    'commission_amount',pr.commission_amount,'commission_status',pr.commission_status,
    'status',pr.status,'created_at',pr.created_at
  ) order by pr.created_at desc),'[]'::jsonb)
  into v_projects
  from public.business_partner_projects pr
  join public.business_partner_referrals r on r.id=pr.referral_id
  where r.partner_id=v_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',po.id,'business_name',r.business_name,'amount',po.amount,'currency',po.currency,
    'paid_at',po.paid_at,'payment_reference',po.payment_reference
  ) order by po.paid_at desc),'[]'::jsonb)
  into v_payouts
  from public.business_partner_payouts po
  join public.business_partner_referrals r on r.id=po.referral_id
  where r.partner_id=v_id;

  return jsonb_build_object(
    'partner',to_jsonb(v_partner),
    'payout_profile',case when v_profile is null then null else jsonb_build_object(
      'country',v_profile.country,'payout_method',v_profile.payout_method,
      'provider_name',v_profile.provider_name,'account_holder_name',v_profile.account_holder_name,
      'currency',v_profile.currency,'updated_at',v_profile.updated_at) end,
    'referrals',v_referrals,
    'projects',v_projects,
    'payouts',v_payouts
  );
end;
$function$;
