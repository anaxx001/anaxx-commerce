-- Referral partner onboarding, agreement acceptance, private portal and payout profiles.
alter table public.referral_applications add column if not exists agreement_version text, add column if not exists agreement_accepted_at timestamptz, add column if not exists agreement_text_snapshot text;
alter table public.referral_leads add column if not exists contact_permission_confirmed boolean not null default false, add column if not exists contact_permission_confirmed_at timestamptz;

create table if not exists public.referral_agreement_versions(version text primary key,title text not null,body text not null,is_active boolean not null default false,created_at timestamptz not null default now());
alter table public.referral_agreement_versions enable row level security;
drop policy if exists "referral agreement admin manage" on public.referral_agreement_versions;
create policy "referral agreement admin manage" on public.referral_agreement_versions for all to authenticated using(public.is_admin()) with check(public.is_admin());
grant select,insert,update,delete on public.referral_agreement_versions to authenticated;

insert into public.referral_agreement_versions(version,title,body,is_active) values(
'2026-12-30-v1','Anaxx Commerce Referral Partner Agreement',
'ANAXX COMMERCE — REFERRAL PARTNER AGREEMENT

Version: 2026-12-30-v1

1. PURPOSE AND STATUS
This agreement governs participation in the Anaxx Commerce Referral Programme. A referral partner introduces prospective business clients to Anaxx Commerce and may earn commission on eligible projects. The partner is an independent referrer, not an employee, agent, reseller or legal representative of Anaxx Commerce.

2. PARTNER RESPONSIBILITIES
The partner must provide accurate information, make genuine introductions, obtain the business contact’s permission before submitting their personal or business contact details, and communicate honestly about Anaxx Commerce. The partner must not make guarantees, quote unauthorised prices, promise delivery dates, negotiate contracts, collect client funds, or represent that they can bind Anaxx Commerce.

3. ANAXX COMMERCE RESPONSIBILITIES
Anaxx Commerce handles prospect contact after permission is given, consultation, scope, pricing, client agreements, invoicing, payment collection, project delivery and client support. Anaxx Commerce may accept or decline any prospect and independently determines whether a project proceeds.

4. ELIGIBLE REFERRALS
A referral must be a genuine new prospect submitted through the partner’s private portal while the partner is active. It must not already be an active prospect, existing client, duplicate submission or a business already in substantive sales discussions with Anaxx Commerce. Anaxx Commerce determines attribution in good faith using its records. A referral is not guaranteed to become a client.

5. COMMISSION
The standard commission rate is 20% of the eligible project fee. A 30% founding-partner rate applies only where expressly confirmed by Anaxx Commerce at approval. The rate attached to an eligible referral is the rate recorded for the partner when the referral is accepted, subject to correction of an obvious administrative error before a client agreement is concluded.

6. WHEN COMMISSION IS EARNED AND PAID
Commission becomes eligible only after the referred client has converted and Anaxx Commerce has received and verified the full agreed project fee in the same currency. Partial payments do not qualify. Commission is calculated on the agreed eligible project fee, excluding refunds, chargebacks, taxes and pass-through expenses where applicable. Payout is made through a supported payment route after internal review and is recorded in the programme console. The partner is responsible for ensuring payout details are accurate and for any recipient-side fees or taxes.

7. NO AUTHORITY TO COLLECT MONEY
The partner must never collect client payments on behalf of Anaxx Commerce or ask clients to pay into a personal account. All client payments must be made through payment instructions issued directly by Anaxx Commerce.

8. CONFIDENTIALITY AND DATA HANDLING
The partner must keep non-public business, pricing, client and programme information confidential. The partner may submit personal data only where they have permission or another lawful basis to do so. Data must not be reused for unrelated marketing, sold, disclosed or retained unnecessarily. The partner must promptly tell Anaxx Commerce if they become aware of a data incident involving referral information.

9. COMMUNICATION AND CONDUCT
Partners must communicate respectfully and must not spam, harass, mislead or make unlawful or deceptive claims. Anaxx Commerce may provide programme guidance and may update operational processes with reasonable notice.

10. SUSPENSION AND TERMINATION
A partner may pause participation by contacting Partner Relations. Anaxx Commerce may pause or remove a partner for suspected fraud, misleading claims, unauthorised promises, privacy violations, misuse of referral links, inactivity or other material breach. Removal ends the ability to submit new referrals and access the private portal. Properly attributed historical referrals, verified commissions and outstanding obligations remain subject to review and this agreement. Fraudulent or disputed claims may be withheld while investigated.

11. DISPUTES AND RECORDS
The programme console records applications, agreement acceptance, referrals, payment verification, commission decisions and payouts. The parties should first attempt to resolve disputes through Partner Relations. Anaxx Commerce will review relevant records and communicate its decision. Nothing in this agreement removes rights that cannot legally be excluded.

12. CHANGES
Anaxx Commerce may revise this agreement prospectively. A material revision will be assigned a new version and partners may be asked to accept it before continuing to use the portal. The accepted version and timestamp are retained with the application record.

13. ACCEPTANCE
By selecting the acceptance checkbox and submitting an application, the applicant confirms that they have read, understood and agreed to this Referral Partner Agreement. Acceptance does not guarantee approval or appointment as a referral partner.',
true) on conflict(version) do update set title=excluded.title,body=excluded.body,is_active=true;

create table if not exists public.referral_programme_settings(id smallint primary key default 1 check(id=1),partner_relations_whatsapp text not null default '',partner_relations_display_name text not null default 'Anaxx Commerce — Partner Relations',approval_message_template text not null default 'Congratulations, {{name}}! Your application to join the Anaxx Commerce Referral Programme has been approved. Your commission rate is {{rate}}%. Your referral code is {{code}}. Your private partner portal: {{portal_url}}. Use the portal to submit introductions and register your payout details. Please obtain permission before submitting a business contact. Anaxx Commerce handles consultation, agreements and delivery.',commission_message_template text not null default 'Hello {{name}}, your referral commission of {{amount}} {{currency}} is now {{status}}. Please contact Partner Relations if you have any questions.',private_portal_base_url text not null default 'https://anaxx-commerce.pages.dev/referrals/partner/',founding_partner_limit integer not null default 10 check(founding_partner_limit between 0 and 500),updated_at timestamptz not null default now());
insert into public.referral_programme_settings(id) values(1) on conflict(id) do nothing;
alter table public.referral_programme_settings enable row level security;
drop policy if exists "referral programme settings admin manage" on public.referral_programme_settings;
create policy "referral programme settings admin manage" on public.referral_programme_settings for all to authenticated using(public.is_admin()) with check(public.is_admin());
grant select,insert,update on public.referral_programme_settings to authenticated;

create table if not exists public.referrer_portal_tokens(id uuid primary key default gen_random_uuid(),referrer_id uuid not null references public.referrers(id) on delete cascade,token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),created_at timestamptz not null default now(),expires_at timestamptz not null default(now()+interval '365 days'),revoked_at timestamptz);
create index if not exists referrer_portal_tokens_referrer_idx on public.referrer_portal_tokens(referrer_id);
alter table public.referrer_portal_tokens enable row level security;
drop policy if exists "referrer portal tokens admin manage" on public.referrer_portal_tokens;
create policy "referrer portal tokens admin manage" on public.referrer_portal_tokens for all to authenticated using(public.is_admin()) with check(public.is_admin());
grant select,insert,update,delete on public.referrer_portal_tokens to authenticated;

create table if not exists public.referral_partner_payout_profiles(id uuid primary key default gen_random_uuid(),referrer_id uuid not null unique references public.referrers(id) on delete cascade,country text not null,payout_method text not null check(payout_method in ('bank','mobile_money')),provider_name text not null,account_holder_name text not null,account_identifier text not null,currency text not null check(currency ~ '^[A-Z]{3}$'),bank_code text,swift_bic text,additional_instructions text,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
alter table public.referral_partner_payout_profiles enable row level security;
drop policy if exists "referral payout profiles admin manage" on public.referral_partner_payout_profiles;
create policy "referral payout profiles admin manage" on public.referral_partner_payout_profiles for all to authenticated using(public.is_admin()) with check(public.is_admin());
grant select,insert,update,delete on public.referral_partner_payout_profiles to authenticated;

drop policy if exists "referral leads public submit" on public.referral_leads;
revoke insert on public.referral_leads from anon;
revoke insert on public.referral_leads from authenticated;
grant select,insert,update,delete on public.referral_leads to authenticated;

create or replace function public.get_active_referral_agreement() returns jsonb language sql security definer set search_path=public,pg_temp stable as $$
 select jsonb_build_object('version',version,'title',title,'body',body) from public.referral_agreement_versions where is_active=true order by created_at desc limit 1;
$$;
revoke all on function public.get_active_referral_agreement() from public;
grant execute on function public.get_active_referral_agreement() to anon,authenticated;

create or replace function public.validate_referral_application_agreement() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_body text;
begin
 select body into v_body from public.referral_agreement_versions where version=new.agreement_version and is_active=true;
 if v_body is null or new.agreement_text_snapshot is distinct from v_body or new.agreement_accepted_at is null or new.agreement_accepted_at>now() then
  raise exception 'You must review and accept the current Referral Partner Agreement before applying.';
 end if;
 return new;
end;
$$;
drop trigger if exists referral_application_agreement_check on public.referral_applications;
create trigger referral_application_agreement_check before insert on public.referral_applications for each row execute function public.validate_referral_application_agreement();

create or replace function public.lookup_referrer_portal_partner(p_token_hash text) returns uuid language sql security definer set search_path=public,pg_temp stable as $$
 select t.referrer_id from public.referrer_portal_tokens t join public.referrers r on r.id=t.referrer_id
 where t.token_hash=lower(p_token_hash) and t.revoked_at is null and t.expires_at>now() and r.status in ('active','paused') limit 1;
$$;
revoke all on function public.lookup_referrer_portal_partner(text) from public;

create or replace function public.referral_partner_portal_get(p_token_hash text) returns jsonb language plpgsql security definer set search_path=public,pg_temp stable as $$
declare v_id uuid; v_partner record; v_profile record;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked. Contact Partner Relations.'; end if;
 select id,full_name,email,whatsapp,country,referral_code,commission_rate,status into v_partner from public.referrers where id=v_id;
 select country,payout_method,provider_name,account_holder_name,currency,updated_at into v_profile from public.referral_partner_payout_profiles where referrer_id=v_id;
 return jsonb_build_object('partner',to_jsonb(v_partner),'payout_profile',case when v_profile is null then null else jsonb_build_object('country',v_profile.country,'payout_method',v_profile.payout_method,'provider_name',v_profile.provider_name,'account_holder_name',v_profile.account_holder_name,'currency',v_profile.currency,'updated_at',v_profile.updated_at) end);
end;
$$;
revoke all on function public.referral_partner_portal_get(text) from public;
grant execute on function public.referral_partner_portal_get(text) to anon,authenticated;

create or replace function public.referral_partner_submit_lead(p_token_hash text,p_payload jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_partner record; v_lead_id uuid;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 select * into v_partner from public.referrers where id=v_id;
 if v_partner.status<>'active' then raise exception 'Your partner account is paused. Contact Partner Relations before submitting new referrals.'; end if;
 if coalesce((p_payload->>'contact_permission_confirmed')::boolean,false) is not true then raise exception 'Confirm that the business contact has agreed to be contacted before submitting this introduction.'; end if;
 if length(btrim(coalesce(p_payload->>'business_name',''))) not between 2 and 160 or length(btrim(coalesce(p_payload->>'contact_name',''))) not between 2 and 120 then raise exception 'Enter a valid business name and contact name.'; end if;
 insert into public.referral_leads(referral_code,contact_name,business_name,email,whatsapp,website,country,notes,contact_permission_confirmed,contact_permission_confirmed_at)
 values(v_partner.referral_code,btrim(p_payload->>'contact_name'),btrim(p_payload->>'business_name'),nullif(lower(btrim(p_payload->>'email')),''),nullif(btrim(p_payload->>'whatsapp'),''),nullif(btrim(p_payload->>'website'),''),nullif(btrim(p_payload->>'country'),''),nullif(btrim(p_payload->>'notes'),''),true,now()) returning id into v_lead_id;
 return v_lead_id;
end;
$$;
revoke all on function public.referral_partner_submit_lead(text,jsonb) from public;
grant execute on function public.referral_partner_submit_lead(text,jsonb) to anon,authenticated;

create or replace function public.referral_partner_save_payout_profile(p_token_hash text,p_payload jsonb) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_method text; v_currency text;
begin
 v_id:=public.lookup_referrer_portal_partner(p_token_hash);
 if v_id is null then raise exception 'This partner link is invalid, expired or revoked.'; end if;
 v_method:=p_payload->>'payout_method'; v_currency:=upper(btrim(coalesce(p_payload->>'currency','')));
 if v_method not in ('bank','mobile_money') or length(btrim(coalesce(p_payload->>'country','')))<2 or length(btrim(coalesce(p_payload->>'provider_name','')))<2 or length(btrim(coalesce(p_payload->>'account_holder_name','')))<2 or length(btrim(coalesce(p_payload->>'account_identifier','')))<4 or v_currency !~ '^[A-Z]{3}$' then raise exception 'Complete all required payout details with a valid three-letter currency code.'; end if;
 insert into public.referral_partner_payout_profiles(referrer_id,country,payout_method,provider_name,account_holder_name,account_identifier,currency,bank_code,swift_bic,additional_instructions,updated_at)
 values(v_id,btrim(p_payload->>'country'),v_method,btrim(p_payload->>'provider_name'),btrim(p_payload->>'account_holder_name'),btrim(p_payload->>'account_identifier'),v_currency,nullif(btrim(p_payload->>'bank_code'),''),nullif(btrim(p_payload->>'swift_bic'),''),nullif(btrim(p_payload->>'additional_instructions'),''),now())
 on conflict(referrer_id) do update set country=excluded.country,payout_method=excluded.payout_method,provider_name=excluded.provider_name,account_holder_name=excluded.account_holder_name,account_identifier=excluded.account_identifier,currency=excluded.currency,bank_code=excluded.bank_code,swift_bic=excluded.swift_bic,additional_instructions=excluded.additional_instructions,updated_at=now();
 return true;
end;
$$;
revoke all on function public.referral_partner_save_payout_profile(text,jsonb) from public;
grant execute on function public.referral_partner_save_payout_profile(text,jsonb) to anon,authenticated;

create or replace function public.admin_issue_referrer_portal_token(p_referrer_id uuid,p_token_hash text) returns timestamptz language plpgsql security definer set search_path=public,pg_temp as $$
declare v_expiry timestamptz;
begin
 if not public.is_admin() then raise exception 'Administrator access required.'; end if;
 if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid portal token hash.'; end if;
 if not exists(select 1 from public.referrers where id=p_referrer_id and status in ('active','paused')) then raise exception 'Only active or paused partners can receive portal access.'; end if;
 update public.referrer_portal_tokens set revoked_at=now() where referrer_id=p_referrer_id and revoked_at is null;
 insert into public.referrer_portal_tokens(referrer_id,token_hash) values(p_referrer_id,lower(p_token_hash)) returning expires_at into v_expiry;
 return v_expiry;
end;
$$;
revoke all on function public.admin_issue_referrer_portal_token(uuid,text) from public;
grant execute on function public.admin_issue_referrer_portal_token(uuid,text) to authenticated;

create or replace function public.enforce_referral_founding_limit() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_limit integer; v_count integer;
begin
 if new.commission_rate>=0.30 then
  select founding_partner_limit into v_limit from public.referral_programme_settings where id=1; v_limit:=coalesce(v_limit,10);
  select count(*) into v_count from public.referrers where commission_rate>=0.30 and status<>'removed' and (tg_op='INSERT' or id<>new.id);
  if v_count>=v_limit then raise exception 'The founding-partner allocation is full. Increase the limit in Programme Settings or use the standard rate.'; end if;
 end if;
 return new;
end;
$$;
drop trigger if exists referral_founding_limit_check on public.referrers;
create trigger referral_founding_limit_check before insert or update of commission_rate on public.referrers for each row execute function public.enforce_referral_founding_limit();

create or replace function public.revoke_removed_referrer_portal_access() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status='removed' and old.status is distinct from new.status then update public.referrer_portal_tokens set revoked_at=coalesce(revoked_at,now()) where referrer_id=new.id and revoked_at is null; end if;
 return new;
end;
$$;
drop trigger if exists referral_revoke_removed_portal_access on public.referrers;
create trigger referral_revoke_removed_portal_access after update of status on public.referrers for each row execute function public.revoke_removed_referrer_portal_access();
