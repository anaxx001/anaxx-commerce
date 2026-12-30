-- Anaxx Commerce referral programme
-- Public users may submit applications and leads only. All reads and operational writes are admin-only.
create table if not exists public.referral_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  email text not null check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  whatsapp text not null check (length(btrim(whatsapp)) between 6 and 40),
  country text,
  channels text[] not null default '{}',
  audience text,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_notes text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index if not exists referral_applications_email_pending_idx
  on public.referral_applications (lower(email)) where status = 'pending';

create table if not exists public.referrers (
  id uuid primary key default gen_random_uuid(),
  application_id uuid unique references public.referral_applications(id) on delete set null,
  full_name text not null,
  email text not null,
  whatsapp text not null,
  country text,
  referral_code text not null unique,
  commission_rate numeric(5,4) not null default 0.2000 check (commission_rate between 0.05 and 0.50),
  status text not null default 'active' check (status in ('active','paused')),
  admin_notes text,
  created_at timestamptz not null default now()
);
create unique index if not exists referrers_email_unique_idx on public.referrers(lower(email));

create table if not exists public.referral_leads (
  id uuid primary key default gen_random_uuid(),
  referral_code text not null,
  contact_name text not null check (length(btrim(contact_name)) between 2 and 120),
  business_name text not null check (length(btrim(business_name)) between 2 and 160),
  email text,
  whatsapp text,
  website text,
  country text,
  notes text,
  status text not null default 'new' check (status in ('new','contacted','qualified','converted','lost','duplicate')),
  project_fee numeric(14,2) not null default 0 check (project_fee >= 0),
  currency text not null default 'NGN' check (currency in ('NGN','KES','GHS','USD','AED','SAR','BRL','MXN','GBP','EUR')),
  commission_rate numeric(5,4) not null default 0 check (commission_rate between 0 and 0.50),
  commission_amount numeric(14,2) not null default 0 check (commission_amount >= 0),
  commission_status text not null default 'not_eligible' check (commission_status in ('not_eligible','pending','approved','paid','void')),
  converted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists referral_leads_code_idx on public.referral_leads(referral_code);
create index if not exists referral_leads_status_idx on public.referral_leads(status, commission_status);

create table if not exists public.referral_payouts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null unique references public.referral_leads(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null,
  paid_at timestamptz not null default now(),
  payment_reference text,
  notes text,
  created_at timestamptz not null default now()
);

create or replace function public.referral_code_is_active(p_code text)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1 from public.referrers
    where referral_code = upper(btrim(p_code)) and status = 'active'
  );
$$;
revoke all on function public.referral_code_is_active(text) from public;
grant execute on function public.referral_code_is_active(text) to anon, authenticated;

create or replace function public.validate_referral_lead_code()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.referral_code_is_active(new.referral_code) then
    raise exception 'This referral code is invalid or inactive.';
  end if;
  new.referral_code := upper(btrim(new.referral_code));
  return new;
end;
$$;
drop trigger if exists referral_lead_code_check on public.referral_leads;
create trigger referral_lead_code_check
before insert on public.referral_leads
for each row execute function public.validate_referral_lead_code();

create or replace function public.touch_referral_lead_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists referral_lead_updated_at on public.referral_leads;
create trigger referral_lead_updated_at
before update on public.referral_leads
for each row execute function public.touch_referral_lead_updated_at();

alter table public.referral_applications enable row level security;
alter table public.referrers enable row level security;
alter table public.referral_leads enable row level security;
alter table public.referral_payouts enable row level security;

drop policy if exists "referral applications public submit" on public.referral_applications;
create policy "referral applications public submit" on public.referral_applications
  for insert to anon, authenticated with check (status = 'pending' and reviewed_at is null and admin_notes is null);
drop policy if exists "referral applications admin manage" on public.referral_applications;
create policy "referral applications admin manage" on public.referral_applications
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "referrers admin manage" on public.referrers;
create policy "referrers admin manage" on public.referrers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "referral leads public submit" on public.referral_leads;
create policy "referral leads public submit" on public.referral_leads
  for insert to anon, authenticated with check (
    status = 'new' and project_fee = 0 and commission_rate = 0
    and commission_amount = 0 and commission_status = 'not_eligible'
    and converted_at is null
  );
drop policy if exists "referral leads admin manage" on public.referral_leads;
create policy "referral leads admin manage" on public.referral_leads
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "referral payouts admin manage" on public.referral_payouts;
create policy "referral payouts admin manage" on public.referral_payouts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant insert on public.referral_applications to anon, authenticated;
grant select, insert, update, delete on public.referral_applications to authenticated;
grant select, insert, update, delete on public.referrers to authenticated;
grant insert on public.referral_leads to anon, authenticated;
grant select, insert, update, delete on public.referral_leads to authenticated;
grant select, insert, update, delete on public.referral_payouts to authenticated;


create or replace function public.record_referral_payout(
  p_lead_id uuid,
  p_payment_reference text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lead public.referral_leads%rowtype;
  v_payout_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  select * into v_lead from public.referral_leads where id = p_lead_id for update;
  if not found then raise exception 'Referral lead not found.'; end if;
  if v_lead.status <> 'converted' or v_lead.commission_status <> 'approved' then
    raise exception 'Only approved commissions on converted clients can be paid.';
  end if;
  if v_lead.commission_amount <= 0 then raise exception 'Commission amount must be greater than zero.'; end if;
  insert into public.referral_payouts(lead_id, amount, currency, payment_reference, notes)
  values (v_lead.id, v_lead.commission_amount, v_lead.currency, nullif(btrim(p_payment_reference),''), nullif(btrim(p_notes),''))
  returning id into v_payout_id;
  update public.referral_leads set commission_status = 'paid' where id = v_lead.id;
  return v_payout_id;
end;
$$;
revoke all on function public.record_referral_payout(uuid,text,text) from public;
grant execute on function public.record_referral_payout(uuid,text,text) to authenticated;
