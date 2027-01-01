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
      nullif(btrim(p_payment_reference),''),nullif(btrim(p_notes),''));
    update public.business_partner_commission_ledger l
    set status='paid',paid_at=now()
    where l.id in (
      select i.ledger_id from public.business_partner_commission_statement_items i
      where i.statement_id=v_request.statement_id
    ) and l.referral_id=v_item.referral_id
      and l.project_id is not distinct from v_item.project_id
      and l.status='approved';

    if v_item.project_id is null then
      update public.business_partner_referrals r set commission_status=
        case when exists(select 1 from public.business_partner_commission_ledger l
          where l.referral_id=r.id and l.project_id is null and l.status in ('approved','pending'))
          then 'approved' else 'paid' end
      where r.id=v_item.referral_id;
    else
      update public.business_partner_projects p set commission_status=
        case when exists(select 1 from public.business_partner_commission_ledger l
          where l.project_id=p.id and l.status in ('approved','pending'))
          then 'approved' else 'paid' end
      where p.id=v_item.project_id;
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
revoke all on function public.admin_complete_business_partner_payout_request(uuid,text,text) from public,anon;
grant execute on function public.admin_complete_business_partner_payout_request(uuid,text,text) to authenticated;
