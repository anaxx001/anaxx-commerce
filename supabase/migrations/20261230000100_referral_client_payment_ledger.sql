alter table public.referral_leads add column if not exists agreed_project_fee numeric(12,2) not null default 0;
create table if not exists public.referral_client_payments (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.referral_leads(id) on delete cascade,
 amount numeric(12,2) not null check(amount>0),
 currency text not null default 'NGN',
 payment_method text not null default 'Bank transfer',
 payment_reference text,
 paid_at timestamptz not null default now(),
 verification_status text not null default 'pending' check(verification_status in ('pending','verified','rejected')),
 notes text,
 created_at timestamptz not null default now(),
 verified_at timestamptz,
 verified_by uuid references auth.users(id)
);
create index if not exists referral_client_payments_lead_idx on public.referral_client_payments(lead_id,paid_at desc);
alter table public.referral_client_payments enable row level security;
create policy "referral client payments admin manage" on public.referral_client_payments for all to authenticated using(public.is_admin()) with check(public.is_admin());
grant select,insert,update,delete on public.referral_client_payments to authenticated;