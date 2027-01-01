begin;
alter table public.referral_payout_requests drop column if exists payout_due_at;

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
    'id',l.id,'business_name',l.business_name,'country',l.country,'status',l.status,
    'created_at',l.created_at,'agreed_project_fee',l.agreed_project_fee,'currency',l.currency,
    'commission_rate',l.commission_rate,'commission_amount',l.commission_amount,
    'commission_status',l.commission_status,'converted_at',l.converted_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_referrals
  from public.referral_leads l where l.referral_code = v_partner.referral_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'lead_id',p.lead_id,'business_name',l.business_name,'amount',p.amount,
    'currency',p.currency,'paid_at',p.paid_at,'payment_reference',p.payment_reference
  ) order by p.paid_at desc), '[]'::jsonb)
  into v_payouts
  from public.referral_payouts p
  join public.referral_leads l on l.id = p.lead_id
  where l.referral_code = v_partner.referral_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'lead_id',r.lead_id,'business_name',l.business_name,'amount',r.amount,
    'currency',r.currency,'status',r.status,'requested_at',r.requested_at,
    'reviewed_at',r.reviewed_at,'paid_at',r.paid_at,'partner_message',r.partner_message
  ) order by r.requested_at desc), '[]'::jsonb)
  into v_requests
  from public.referral_payout_requests r
  join public.referral_leads l on l.id = r.lead_id
  where r.referrer_id = v_id;

  return jsonb_build_object(
    'partner',to_jsonb(v_partner),
    'payout_profile',case when v_profile is null then null else jsonb_build_object(
      'country',v_profile.country,'payout_method',v_profile.payout_method,
      'provider_name',v_profile.provider_name,'account_holder_name',v_profile.account_holder_name,
      'currency',v_profile.currency,'updated_at',v_profile.updated_at
    ) end,
    'referrals',v_referrals,'payout_history',v_payouts,'payout_requests',v_requests
  );
end;
$function$;

revoke all on function public.referral_partner_portal_get(text) from public;
grant execute on function public.referral_partner_portal_get(text) to anon, authenticated;
commit;