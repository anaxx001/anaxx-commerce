begin;

create table if not exists public.referral_payout_requests (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.referral_leads(id) on delete restrict,
  referrer_id uuid not null references public.referrers(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR')),
  status text not null default 'submitted' check (status in ('submitted','approved','rejected','paid')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  paid_at timestamptz,
  admin_notes text
);

create index if not exists referral_payout_requests_partner_idx
  on public.referral_payout_requests(referrer_id, requested_at desc);
create unique index if not exists referral_payout_requests_one_open_per_lead_idx
  on public.referral_payout_requests(lead_id)
  where status in ('submitted','approved');

alter table public.referral_payout_requests enable row level security;
revoke all on public.referral_payout_requests from anon, public;
grant select, insert, update, delete on public.referral_payout_requests to authenticated;
drop policy if exists "referral payout requests admin manage" on public.referral_payout_requests;
create policy "referral payout requests admin manage"
  on public.referral_payout_requests for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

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

revoke all on function public.referral_partner_request_payout(text,uuid) from public;
grant execute on function public.referral_partner_request_payout(text,uuid) to anon, authenticated;

create or replace function public.referral_partner_portal_get(p_token_hash text)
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
  v_payouts jsonb;
  v_requests jsonb;
begin
  v_id := public.lookup_referrer_portal_partner(p_token_hash);
  if v_id is null then
    raise exception 'This partner link is invalid, expired or revoked. Contact Partner Relations.';
  end if;

  select id,full_name,email,whatsapp,country,referral_code,commission_rate,status
    into v_partner
  from public.referrers where id = v_id;

  select country,payout_method,provider_name,account_holder_name,currency,updated_at
    into v_profile
  from public.referral_partner_payout_profiles where referrer_id = v_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,
    'business_name',l.business_name,
    'country',l.country,
    'status',l.status,
    'created_at',l.created_at,
    'agreed_project_fee',l.agreed_project_fee,
    'currency',l.currency,
    'commission_rate',l.commission_rate,
    'commission_amount',l.commission_amount,
    'commission_status',l.commission_status,
    'converted_at',l.converted_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_referrals
  from public.referral_leads l
  where l.referral_code = v_partner.referral_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,
    'lead_id',p.lead_id,
    'business_name',l.business_name,
    'amount',p.amount,
    'currency',p.currency,
    'paid_at',p.paid_at,
    'payment_reference',p.payment_reference
  ) order by p.paid_at desc), '[]'::jsonb)
  into v_payouts
  from public.referral_payouts p
  join public.referral_leads l on l.id = p.lead_id
  where l.referral_code = v_partner.referral_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,
    'lead_id',r.lead_id,
    'business_name',l.business_name,
    'amount',r.amount,
    'currency',r.currency,
    'status',r.status,
    'requested_at',r.requested_at,
    'reviewed_at',r.reviewed_at,
    'paid_at',r.paid_at
  ) order by r.requested_at desc), '[]'::jsonb)
  into v_requests
  from public.referral_payout_requests r
  join public.referral_leads l on l.id = r.lead_id
  where r.referrer_id = v_id;

  return jsonb_build_object(
    'partner',to_jsonb(v_partner),
    'payout_profile',case when v_profile is null then null else jsonb_build_object(
      'country',v_profile.country,
      'payout_method',v_profile.payout_method,
      'provider_name',v_profile.provider_name,
      'account_holder_name',v_profile.account_holder_name,
      'currency',v_profile.currency,
      'updated_at',v_profile.updated_at
    ) end,
    'referrals',v_referrals,
    'payout_history',v_payouts,
    'payout_requests',v_requests
  );
end;
$function$;

revoke all on function public.referral_partner_portal_get(text) from public;
grant execute on function public.referral_partner_portal_get(text) to anon, authenticated;

create or replace function public.record_referral_payout(
  p_lead_id uuid,
  p_payment_reference text default null,
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = public, pg_temp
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

  update public.referral_payout_requests
  set status = 'paid', paid_at = now(), reviewed_at = coalesce(reviewed_at, now())
  where lead_id = v_lead.id and status in ('submitted','approved');

  return v_payout_id;
end;
$function$;

revoke all on function public.record_referral_payout(uuid,text,text) from public;
grant execute on function public.record_referral_payout(uuid,text,text) to authenticated;

commit;