-- Cancel unpaid commission entries when a refund leaves zero eligible commission,
-- even if the client payment is not fully refunded.
CREATE OR REPLACE FUNCTION public.admin_record_business_partner_refund(p_payment_id uuid, p_refund_amount numeric, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_payment public.business_partner_client_payments%rowtype;
  v_ledger public.business_partner_commission_ledger%rowtype;
  v_new_refunded numeric(14,2);
  v_remaining_ratio numeric(14,8);
  v_new_eligible numeric(14,2);
  v_new_commission numeric(14,2);
  v_reduction numeric(14,2);
  v_recovery numeric(14,2):=0;
  v_adjustment uuid;
  v_statement_id uuid;
  v_statement_total numeric(14,2);
  v_statement_status text;
  v_due date;
  v_days integer:=0;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_refund_amount<=0 or nullif(btrim(p_reason),'') is null then
    raise exception 'Enter a positive refund amount and a documented reason.';
  end if;

  select * into v_payment from public.business_partner_client_payments where id=p_payment_id for update;
  if not found then raise exception 'Client payment not found.'; end if;
  if v_payment.verification_status<>'verified' then
    raise exception 'Only verified client payments can have refunds recorded.';
  end if;
  if p_refund_amount>v_payment.amount-v_payment.refunded_amount then
    raise exception 'Refund amount exceeds the unrefunded payment balance.';
  end if;

  select * into v_ledger from public.business_partner_commission_ledger
  where client_payment_id=p_payment_id for update;
  if not found then raise exception 'Commission ledger entry not found for this payment.'; end if;
  if v_ledger.status='cancelled' then raise exception 'This commission entry is already cancelled.'; end if;

  v_new_refunded:=v_payment.refunded_amount+p_refund_amount;
  v_new_eligible:=greatest(0,v_payment.amount-v_new_refunded-v_payment.tax_amount-v_payment.pass_through_amount);
  v_new_commission:=round(v_new_eligible*v_ledger.commission_rate,2);
  v_reduction:=greatest(0,v_ledger.commission_amount-v_new_commission);

  if v_ledger.status='paid' then
    v_recovery:=v_reduction;
  end if;

  insert into public.business_partner_commission_adjustments(
    ledger_id,partner_id,referral_id,project_id,client_payment_id,currency,
    adjustment_type,refund_amount,commission_reduction,partner_recovery_amount,
    status,reason,created_by
  ) values (
    v_ledger.id,v_ledger.partner_id,v_ledger.referral_id,v_ledger.project_id,p_payment_id,v_ledger.currency,
    case when v_new_refunded=v_payment.amount then 'full_refund' else 'partial_refund' end,
    p_refund_amount,v_reduction,v_recovery,
    case when v_recovery>0 then 'offset_pending' else 'recorded' end,
    btrim(p_reason),auth.uid()
  ) returning id into v_adjustment;

  update public.business_partner_client_payments
  set refunded_amount=v_new_refunded,refund_notes=concat_ws(E'\n',refund_notes,btrim(p_reason)),
      refund_recorded_at=now(),refund_recorded_by=auth.uid()
  where id=p_payment_id;

  update public.business_partner_commission_ledger
  set eligible_revenue=v_new_eligible,commission_amount=v_new_commission,
      status=case
        when v_ledger.status<>'paid' and v_new_commission<=0 then 'cancelled'
        when v_new_refunded=v_payment.amount and v_ledger.status<>'paid' then 'cancelled'
        when v_ledger.status='held' then 'held'
        when v_ledger.status='paid' then 'paid'
        else v_ledger.status
      end
  where id=v_ledger.id;

  select i.statement_id into v_statement_id
  from public.business_partner_commission_statement_items i
  where i.ledger_id=v_ledger.id;

  if v_statement_id is not null and v_ledger.status<>'paid' then
    if v_new_commission>0 and v_new_refunded<v_payment.amount then
      update public.business_partner_commission_statement_items
      set amount=v_new_commission where ledger_id=v_ledger.id;
    else
      delete from public.business_partner_commission_statement_items where ledger_id=v_ledger.id;
    end if;

    select coalesce(sum(amount),0) into v_statement_total
    from public.business_partner_commission_statement_items where statement_id=v_statement_id;
    select status into v_statement_status from public.business_partner_commission_statements
    where id=v_statement_id for update;

    if v_statement_total<=0 then
      update public.business_partner_commission_statements set status='void',total_amount=0
      where id=v_statement_id;
      update public.business_partner_payout_requests
      set status='cancelled',admin_notes=concat_ws(E'\n',admin_notes,'Cancelled because a refund removed all payable commission from this statement.')
      where statement_id=v_statement_id and status in ('submitted','under_review','approved');
    else
      update public.business_partner_commission_statements set total_amount=v_statement_total
      where id=v_statement_id and status<>'paid';
      if v_statement_status='requested' then
        v_due:=current_date;
        v_days:=0;
        while v_days<10 loop
          v_due:=v_due+1;
          if extract(isodow from v_due)::integer<=5 then v_days:=v_days+1; end if;
        end loop;
        update public.business_partner_payout_requests
        set amount=v_statement_total,status='submitted',reviewed_at=null,reviewed_by=null,
            admin_notes='Statement revised due to a recorded refund. Please review the updated amount.',
            payout_due_at=v_due
        where statement_id=v_statement_id and status in ('submitted','under_review','approved');
      end if;
    end if;
  end if;

  if v_ledger.project_id is null then
    update public.business_partner_referrals r set
      commission_amount=(select coalesce(sum(l.commission_amount),0) from public.business_partner_commission_ledger l
        where l.referral_id=r.id and l.project_id is null and l.status<>'cancelled'),
      commission_status=case when not exists(select 1 from public.business_partner_commission_ledger l
        where l.referral_id=r.id and l.project_id is null and l.status in ('pending','approved','paid'))
        then 'cancelled' else r.commission_status end
    where r.id=v_ledger.referral_id and r.commission_status<>'paid';
  else
    update public.business_partner_projects p set
      commission_amount=(select coalesce(sum(l.commission_amount),0) from public.business_partner_commission_ledger l
        where l.project_id=p.id and l.status<>'cancelled'),
      commission_status=case when not exists(select 1 from public.business_partner_commission_ledger l
        where l.project_id=p.id and l.status in ('pending','approved','paid'))
        then 'cancelled' else p.commission_status end
    where p.id=v_ledger.project_id and p.commission_status<>'paid';
  end if;

  return v_adjustment;
end;
$function$
;
