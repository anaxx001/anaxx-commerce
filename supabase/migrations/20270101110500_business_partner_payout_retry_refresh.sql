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

  select id,status into v_request,v_request_status
  from public.business_partner_payout_requests
  where statement_id=v_statement.id
  for update;

  v_due:=current_date;
  v_days:=0;
  while v_days<10 loop
    v_due:=v_due+1;
    if extract(isodow from v_due)::integer<=5 then v_days:=v_days+1; end if;
  end loop;

  if found then
    if v_request_status<>'rejected' then raise exception 'A payout request already exists for this statement.'; end if;
    update public.business_partner_payout_requests
    set amount=v_statement.total_amount,currency=v_statement.currency,
        status='submitted',requested_at=now(),reviewed_at=null,reviewed_by=null,
        admin_notes=null,payout_reference=null,paid_at=null,payout_due_at=v_due
    where id=v_request;
  else
    insert into public.business_partner_payout_requests(partner_id,statement_id,amount,currency,payout_due_at)
    values(v_partner,v_statement.id,v_statement.total_amount,v_statement.currency,v_due)
    returning id into v_request;
  end if;

  update public.business_partner_commission_statements set status='requested' where id=v_statement.id;
  return v_request;
end;
$function$;
revoke all on function public.business_partner_request_payout(text,uuid) from public;
grant execute on function public.business_partner_request_payout(text,uuid) to anon,authenticated;
