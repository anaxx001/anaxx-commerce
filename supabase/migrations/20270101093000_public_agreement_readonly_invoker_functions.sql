-- Public agreement text is intentionally readable, but does not need SECURITY DEFINER.
-- Give anon read-only access to the public fields of active agreement versions only.
grant select (version,title,body,is_active,created_at)
  on public.business_partner_agreement_versions to anon;
drop policy if exists "business partner agreements public active read"
  on public.business_partner_agreement_versions;
create policy "business partner agreements public active read"
  on public.business_partner_agreement_versions
  for select to anon using (is_active = true);

grant select (version,title,body,is_active,created_at)
  on public.referral_agreement_versions to anon;
drop policy if exists "referral agreements public active read"
  on public.referral_agreement_versions;
create policy "referral agreements public active read"
  on public.referral_agreement_versions
  for select to anon using (is_active = true);

create or replace function public.get_active_business_partner_agreement()
returns jsonb
language sql
stable
security invoker
set search_path to 'public','pg_temp'
as $function$
 select jsonb_build_object('version',version,'title',title,'body',body)
 from public.business_partner_agreement_versions
 where is_active=true order by created_at desc limit 1;
$function$;
revoke execute on function public.get_active_business_partner_agreement() from authenticated;
grant execute on function public.get_active_business_partner_agreement() to anon;

create or replace function public.get_active_referral_agreement()
returns jsonb
language sql
stable
security invoker
set search_path to 'public','pg_temp'
as $function$
 select jsonb_build_object('version',version,'title',title,'body',body)
 from public.referral_agreement_versions
 where is_active=true order by created_at desc limit 1;
$function$;
revoke execute on function public.get_active_referral_agreement() from authenticated;
grant execute on function public.get_active_referral_agreement() to anon;
