-- Business Referral Partner programme: application metadata and controlled approval.
alter table public.business_partner_applications
  add column if not exists applicant_position text,
  add column if not exists registration_status text not null default 'not_provided',
  add column if not exists registration_number text;

alter table public.business_partner_applications
  drop constraint if exists business_partner_applications_status_check;
alter table public.business_partner_applications
  add constraint business_partner_applications_status_check
  check (status = any (array[
    'pending','submitted','under_review','more_information_required',
    'approved','declined','rejected'
  ]));

alter table public.business_partner_applications
  drop constraint if exists business_partner_applications_registration_status_check;
alter table public.business_partner_applications
  add constraint business_partner_applications_registration_status_check
  check (registration_status = any (array[
    'registered','registration_pending','unregistered','not_provided'
  ]));

alter table public.business_partners
  add column if not exists commission_tier text not null default 'standard',
  add column if not exists founding_sequence integer,
  add column if not exists approved_at timestamptz,
  add column if not exists activated_at timestamptz;

alter table public.business_partners
  drop constraint if exists business_partners_commission_tier_check;
alter table public.business_partners
  add constraint business_partners_commission_tier_check
  check (commission_tier = any (array['founding','standard','strategic']));

alter table public.business_partners
  drop constraint if exists business_partners_founding_sequence_check;
alter table public.business_partners
  add constraint business_partners_founding_sequence_check
  check (founding_sequence is null or founding_sequence between 1 and 10);

create unique index if not exists business_partners_founding_sequence_uidx
  on public.business_partners(founding_sequence)
  where founding_sequence is not null;

create or replace function public.admin_approve_business_partner_application(
  p_application_id uuid,
  p_partner_code text,
  p_tier text default null,
  p_commission_rate numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_app public.business_partner_applications%rowtype;
  v_partner_id uuid;
  v_tier text;
  v_rate numeric(5,4);
  v_sequence integer;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  if p_partner_code is null or p_partner_code !~ '^AXB[A-Z0-9]{8}$' then
    raise exception 'A valid unique business partner code is required.';
  end if;

  -- Serialise allocation so concurrent approvals cannot claim the same founding slot.
  perform pg_advisory_xact_lock(hashtext('anaxx_business_partner_founding_allocation'));

  select * into v_app
  from public.business_partner_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Business partner application not found.';
  end if;

  if v_app.status not in ('pending','submitted','under_review') then
    raise exception 'Only pending or actively reviewed applications can be approved.';
  end if;

  if exists(select 1 from public.business_partners where application_id = p_application_id) then
    raise exception 'This application has already been approved.';
  end if;

  if p_tier is null then
    select coalesce(max(founding_sequence),0) + 1
      into v_sequence
    from public.business_partners
    where founding_sequence is not null;

    if v_sequence <= 10 then
      v_tier := 'founding';
      v_rate := 0.30;
    else
      v_tier := 'standard';
      v_rate := 0.25;
      v_sequence := null;
    end if;
  elsif p_tier = 'strategic' then
    if p_commission_rate is null or p_commission_rate <= 0 or p_commission_rate > 0.35 then
      raise exception 'A strategic partner rate must be greater than 0% and no more than 35 percent.';
    end if;
    v_tier := 'strategic';
    v_rate := p_commission_rate;
    v_sequence := null;
  else
    raise exception 'Approval tier must be automatic or strategic.';
  end if;

  insert into public.business_partners(
    application_id, company_name, contact_name, email, whatsapp, country,
    partner_code, commission_rate, commission_tier, founding_sequence,
    status, agreement_version, agreement_accepted_at,
    agreement_text_snapshot, agreement_signature, approved_at, activated_at
  ) values (
    v_app.id, v_app.company_name, v_app.contact_name, v_app.email, v_app.whatsapp, v_app.country,
    p_partner_code, v_rate, v_tier, v_sequence,
    'active', v_app.agreement_version, v_app.agreement_accepted_at,
    v_app.agreement_text_snapshot, v_app.agreement_signature, now(), now()
  ) returning id into v_partner_id;

  update public.business_partner_applications
  set status = 'approved', reviewed_at = now()
  where id = p_application_id;

  return jsonb_build_object(
    'partner_id', v_partner_id,
    'commission_tier', v_tier,
    'commission_rate', v_rate,
    'founding_sequence', v_sequence
  );
end;
$function$;

revoke all on function public.admin_approve_business_partner_application(uuid,text,text,numeric) from public, anon;
grant execute on function public.admin_approve_business_partner_application(uuid,text,text,numeric) to authenticated;
