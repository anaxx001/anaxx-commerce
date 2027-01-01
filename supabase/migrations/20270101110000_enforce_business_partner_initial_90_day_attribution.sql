-- Enforce the agreed 90-calendar-day initial attribution window for business partner referrals.
-- A referral must be converted to a qualifying project within 90 days of acceptance.
-- Full client payment may occur later; conversion records the agreed project relationship.

create or replace function public.guard_business_partner_initial_attribution_window()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
begin
  if new.status = 'converted'
     and old.status is distinct from 'converted' then
    if new.accepted_at is null then
      raise exception 'Anaxx must accept the referral before it can be converted.';
    end if;
    if now() > new.accepted_at + interval '90 days' then
      raise exception 'The 90-day initial referral attribution window has expired.';
    end if;
    if coalesce(new.agreed_project_fee, 0) <= 0 then
      raise exception 'Enter the agreed project fee before marking the referral converted.';
    end if;
    new.converted_at := now();
  elsif old.status = 'converted' then
    new.converted_at := old.converted_at;
  end if;
  return new;
end;
$function$;

drop trigger if exists business_partner_initial_attribution_window_guard
  on public.business_partner_referrals;

create trigger business_partner_initial_attribution_window_guard
before update of status, agreed_project_fee, converted_at
on public.business_partner_referrals
for each row
execute function public.guard_business_partner_initial_attribution_window();
