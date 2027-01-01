-- Keep internal administrator review notes out of the partner-facing portal payload.
CREATE OR REPLACE FUNCTION public.business_partner_portal_get(p_token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_id uuid;
  v_partner record;
  v_profile record;
  v_referrals jsonb;
  v_projects jsonb;
  v_payouts jsonb;
  v_statements jsonb;
  v_requests jsonb;
  v_adjustments jsonb;
begin
  v_id := public.lookup_business_partner_portal(p_token_hash);
  if v_id is null then raise exception 'This business partner link is invalid, expired or revoked.'; end if;
  select id,company_name,contact_name,email,country,partner_code,commission_rate,commission_tier,founding_sequence,status
  into v_partner from public.business_partners where id=v_id;
  select country,payout_method,provider_name,account_holder_name,currency,updated_at
  into v_profile from public.business_partner_payout_profiles where partner_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'business_name',r.business_name,'contact_name',r.contact_name,'country',r.country,
    'status',r.status,'accepted_at',r.accepted_at,'project_fee',r.project_fee,
    'agreed_project_fee',r.agreed_project_fee,'currency',r.currency,
    'commission_rate',r.commission_rate,'commission_amount',r.commission_amount,
    'commission_status',r.commission_status,'created_at',r.created_at,'converted_at',r.converted_at
  ) order by r.created_at desc),'[]'::jsonb) into v_referrals
  from public.business_partner_referrals r where r.partner_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',pr.id,'referral_id',pr.referral_id,'project_name',pr.project_name,
    'project_type',pr.project_type,'agreed_project_fee',pr.agreed_project_fee,
    'currency',pr.currency,'commission_rate',pr.commission_rate,
    'commission_amount',pr.commission_amount,'commission_status',pr.commission_status,
    'status',pr.status,'created_at',pr.created_at
  ) order by pr.created_at desc),'[]'::jsonb) into v_projects
  from public.business_partner_projects pr join public.business_partner_referrals r on r.id=pr.referral_id
  where r.partner_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',po.id,'business_name',r.business_name,'project_name',pr.project_name,
    'amount',po.amount,'currency',po.currency,'paid_at',po.paid_at,'payment_reference',po.payment_reference
  ) order by po.paid_at desc),'[]'::jsonb) into v_payouts
  from public.business_partner_payouts po join public.business_partner_referrals r on r.id=po.referral_id
  left join public.business_partner_projects pr on pr.id=po.project_id where r.partner_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'statement_number',s.statement_number,'currency',s.currency,
    'total_amount',s.total_amount,'status',s.status,'issued_at',s.issued_at,'notes',s.notes
  ) order by s.issued_at desc),'[]'::jsonb) into v_statements
  from public.business_partner_commission_statements s where s.partner_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',pr.id,'statement_id',pr.statement_id,'amount',pr.amount,'currency',pr.currency,
    'status',pr.status,'requested_at',pr.requested_at,'payout_due_at',pr.payout_due_at,
    'reviewed_at',pr.reviewed_at,'payout_reference',pr.payout_reference,'paid_at',pr.paid_at
  ) order by pr.requested_at desc),'[]'::jsonb) into v_requests
  from public.business_partner_payout_requests pr where pr.partner_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'currency',a.currency,'adjustment_type',a.adjustment_type,
    'refund_amount',a.refund_amount,'commission_reduction',a.commission_reduction,
    'partner_recovery_amount',a.partner_recovery_amount,'status',a.status,
    'reason',a.reason,'created_at',a.created_at
  ) order by a.created_at desc),'[]'::jsonb) into v_adjustments
  from public.business_partner_commission_adjustments a where a.partner_id=v_id;
  return jsonb_build_object(
    'partner',to_jsonb(v_partner),
    'payout_profile',case when v_profile is null then null else jsonb_build_object(
      'country',v_profile.country,'payout_method',v_profile.payout_method,
      'provider_name',v_profile.provider_name,'account_holder_name',v_profile.account_holder_name,
      'currency',v_profile.currency,'updated_at',v_profile.updated_at) end,
    'referrals',v_referrals,'projects',v_projects,'payouts',v_payouts,
    'statements',v_statements,'payout_requests',v_requests,'adjustments',v_adjustments
  );
end;
$function$
;
