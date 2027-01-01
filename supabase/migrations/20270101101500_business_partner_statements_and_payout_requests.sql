create table if not exists public.business_partner_commission_statements (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.business_partners(id) on delete restrict,
  statement_number text not null unique,
  currency text not null check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR')),
  total_amount numeric(14,2) not null check (total_amount > 0),
  status text not null default 'issued' check (status in ('issued','requested','paid','void')),
  issued_at timestamptz not null default now(),
  issued_by uuid,
  notes text
);
create index if not exists business_partner_statements_partner_idx
  on public.business_partner_commission_statements(partner_id,issued_at desc);

create table if not exists public.business_partner_commission_statement_items (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.business_partner_commission_statements(id) on delete restrict,
  ledger_id uuid not null unique references public.business_partner_commission_ledger(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists business_partner_statement_items_statement_idx
  on public.business_partner_commission_statement_items(statement_id);

create table if not exists public.business_partner_payout_requests (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.business_partners(id) on delete restrict,
  statement_id uuid not null unique references public.business_partner_commission_statements(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR')),
  status text not null default 'submitted'
    check (status in ('submitted','under_review','approved','rejected','paid','cancelled')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  payout_due_at date,
  reviewed_by uuid,
  admin_notes text,
  payout_reference text,
  paid_at timestamptz
);
create index if not exists business_partner_payout_requests_partner_idx
  on public.business_partner_payout_requests(partner_id,requested_at desc);

alter table public.business_partner_commission_statements enable row level security;
alter table public.business_partner_commission_statement_items enable row level security;
alter table public.business_partner_payout_requests enable row level security;

revoke all on public.business_partner_commission_statements from anon;
revoke all on public.business_partner_commission_statement_items from anon;
revoke all on public.business_partner_payout_requests from anon;
grant select,insert,update,delete on public.business_partner_commission_statements to authenticated;
grant select,insert,update,delete on public.business_partner_commission_statement_items to authenticated;
grant select,insert,update,delete on public.business_partner_payout_requests to authenticated;

drop policy if exists "business partner statements admin manage" on public.business_partner_commission_statements;
create policy "business partner statements admin manage" on public.business_partner_commission_statements
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "business partner statement items admin manage" on public.business_partner_commission_statement_items;
create policy "business partner statement items admin manage" on public.business_partner_commission_statement_items
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "business partner payout requests admin manage" on public.business_partner_payout_requests;
create policy "business partner payout requests admin manage" on public.business_partner_payout_requests
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.admin_issue_business_partner_commission_statement(
  p_partner_id uuid,
  p_currency text,
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  v_statement uuid;
  v_total numeric(14,2);
  v_number text;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_currency not in ('NGN','KES','GHS','AED','SAR','USD','EUR','ZAR') then
    raise exception 'Unsupported statement currency.';
  end if;
  perform 1 from public.business_partners where id=p_partner_id and status in ('active','paused') for update;
  if not found then raise exception 'Business partner not found or inactive.'; end if;

  select coalesce(sum(l.commission_amount),0) into v_total
  from public.business_partner_commission_ledger l
  where l.partner_id=p_partner_id and l.currency=p_currency and l.status='approved'
    and not exists(select 1 from public.business_partner_commission_statement_items i where i.ledger_id=l.id);
  if v_total<=0 then raise exception 'There is no unstatemented approved commission in this currency.'; end if;

  v_number := 'BP-'||to_char(now() at time zone 'UTC','YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.business_partner_commission_statements(partner_id,statement_number,currency,total_amount,issued_by,notes)
  values(p_partner_id,v_number,p_currency,v_total,auth.uid(),nullif(btrim(p_notes),'')) returning id into v_statement;

  insert into public.business_partner_commission_statement_items(statement_id,ledger_id,amount)
  select v_statement,l.id,l.commission_amount
  from public.business_partner_commission_ledger l
  where l.partner_id=p_partner_id and l.currency=p_currency and l.status='approved'
    and not exists(select 1 from public.business_partner_commission_statement_items i where i.ledger_id=l.id);

  return v_statement;
end;
$function$;

create or replace function public.business_partner_request_payout(
  p_token_hash text,
  p_statement_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_partner uuid;
  v_statement public.business_partner_commission_statements%rowtype;
  v_request uuid;
  v_request_status text;
  v_due date := current_date;
  v_days integer := 0;
begin
  v_partner := public.lookup_business_partner_portal(p_token_hash);
  if v_partner is null then raise exception 'This business partner link is invalid, expired or revoked.'; end if;

  select * into v_statement
  from public.business_partner_commission_statements
  where id=p_statement_id and partner_id=v_partner
  for update;
  if not found then raise exception 'Commission statement not found.'; end if;
  if v_statement.status<>'issued' then raise exception 'This statement is not available for a new payout request.'; end if;
  if not exists(select 1 from public.business_partner_payout_profiles where partner_id=v_partner) then
    raise exception 'Save your payout details before requesting a payout.';
  end if;
  if not exists(
    select 1 from public.business_partner_commission_statement_items i
    join public.business_partner_commission_ledger l on l.id=i.ledger_id
    where i.statement_id=v_statement.id and l.status='approved'
  ) then raise exception 'This statement has no approved commission available.'; end if;

  select id,status into v_request, v_request_status
  from public.business_partner_payout_requests
  where statement_id=v_statement.id
  for update;
  if found then
    if v_request_status<>'rejected' then raise exception 'A payout request already exists for this statement.'; end if;
    v_due:=current_date;
    v_days:=0;
    while v_days<10 loop
      v_due:=v_due+1;
      if extract(isodow from v_due)::integer<=5 then v_days:=v_days+1; end if;
    end loop;
    update public.business_partner_payout_requests
    set status='submitted',requested_at=now(),reviewed_at=null,reviewed_by=null,
        admin_notes=null,payout_reference=null,paid_at=null,payout_due_at=v_due
    where id=v_request;
  else
    v_due:=current_date;
    v_days:=0;
    while v_days<10 loop
      v_due:=v_due+1;
      if extract(isodow from v_due)::integer<=5 then v_days:=v_days+1; end if;
    end loop;
    insert into public.business_partner_payout_requests(partner_id,statement_id,amount,currency,payout_due_at)
    values(v_partner,v_statement.id,v_statement.total_amount,v_statement.currency,v_due)
    returning id into v_request;
  end if;
  update public.business_partner_commission_statements set status='requested' where id=v_statement.id;
  return v_request;
end;
$function$;

create or replace function public.admin_review_business_partner_payout_request(
  p_request_id uuid,
  p_status text,
  p_notes text default null
)
returns void
language plpgsql
set search_path = public, pg_temp
as $function$
declare v_request public.business_partner_payout_requests%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_status not in ('under_review','approved','rejected') then raise exception 'Unsupported payout request status.'; end if;
  select * into v_request from public.business_partner_payout_requests where id=p_request_id for update;
  if not found then raise exception 'Payout request not found.'; end if;
  if v_request.status not in ('submitted','under_review') then raise exception 'This payout request can no longer be reviewed.'; end if;
  update public.business_partner_payout_requests
  set status=p_status,reviewed_at=case when p_status in ('approved','rejected') then now() else reviewed_at end,
      reviewed_by=auth.uid(),admin_notes=nullif(btrim(p_notes),'')
  where id=p_request_id;
  if p_status='rejected' then
    update public.business_partner_commission_statements set status='issued' where id=v_request.statement_id;
  end if;
end;
$function$;

create or replace function public.admin_complete_business_partner_payout_request(
  p_request_id uuid,
  p_payment_reference text default null,
  p_notes text default null
)
returns integer
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  v_request public.business_partner_payout_requests%rowtype;
  v_item record;
  v_count integer := 0;
  v_paid numeric(14,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select * into v_request from public.business_partner_payout_requests where id=p_request_id for update;
  if not found then raise exception 'Payout request not found.'; end if;
  if v_request.status<>'approved' then raise exception 'Only approved payout requests can be marked paid.'; end if;

  select coalesce(sum(i.amount),0) into v_paid
  from public.business_partner_commission_statement_items i
  join public.business_partner_commission_ledger l on l.id=i.ledger_id
  where i.statement_id=v_request.statement_id and l.status='approved';
  if round(v_paid,2)<>round(v_request.amount,2) then
    raise exception 'Statement commission no longer matches the approved ledger. Review the statement before paying.';
  end if;

  for v_item in
    select l.referral_id,l.project_id,sum(l.commission_amount) as amount,min(l.currency) as currency
    from public.business_partner_commission_statement_items i
    join public.business_partner_commission_ledger l on l.id=i.ledger_id
    where i.statement_id=v_request.statement_id and l.status='approved'
    group by l.referral_id,l.project_id
  loop
    insert into public.business_partner_payouts(referral_id,project_id,amount,currency,payment_reference,notes)
    values(v_item.referral_id,v_item.project_id,v_item.amount,v_item.currency,
      nullif(btrim(p_payment_reference),''),nullif(btrim(p_notes),'' ));
    update public.business_partner_commission_ledger l
    set status='paid',paid_at=now()
    where l.id in (
      select i.ledger_id from public.business_partner_commission_statement_items i
      where i.statement_id=v_request.statement_id
    ) and l.referral_id=v_item.referral_id
      and l.project_id is not distinct from v_item.project_id
      and l.status='approved';
    if v_item.project_id is null then
      update public.business_partner_referrals set commission_status='paid'
      where id=v_item.referral_id;
    else
      update public.business_partner_projects set commission_status='paid'
      where id=v_item.project_id;
    end if;
    v_count:=v_count+1;
  end loop;

  update public.business_partner_payout_requests
  set status='paid',paid_at=now(),payout_reference=nullif(btrim(p_payment_reference),'')
  where id=p_request_id;
  update public.business_partner_commission_statements set status='paid' where id=v_request.statement_id;
  return v_count;
end;
$function$;

revoke all on function public.business_partner_request_payout(text,uuid) from public;
grant execute on function public.business_partner_request_payout(text,uuid) to anon,authenticated;
revoke all on function public.admin_issue_business_partner_commission_statement(uuid,text,text) from public,anon;
grant execute on function public.admin_issue_business_partner_commission_statement(uuid,text,text) to authenticated;
revoke all on function public.admin_review_business_partner_payout_request(uuid,text,text) from public,anon;
grant execute on function public.admin_review_business_partner_payout_request(uuid,text,text) to authenticated;
revoke all on function public.admin_complete_business_partner_payout_request(uuid,text,text) from public,anon;
grant execute on function public.admin_complete_business_partner_payout_request(uuid,text,text) to authenticated;
