-- Enforce the agreed 90-calendar-day initial attribution window for business partner referrals.
-- A referral must be converted to a qualifying project within 90 days of acceptance.
-- Full client payment may occur later; conversion records the agreed project relationship.
-- Lock acceptance/conversion timestamps and prevent post-verification fee changes.

create or replace function public.guard_business_partner_initial_attribution_window()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
begin
  if old.accepted_at is not null
     and new.accepted_at is distinct from old.accepted_at then
    raise exception 'The original referral acceptance timestamp cannot be changed.';
  end if;

  if old.status = 'converted' and new.status is distinct from 'converted' then
    raise exception 'A converted referral cannot be moved back to an earlier status.';
  end if;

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
    if new.agreed_project_fee is distinct from old.agreed_project_fee
       and exists (
         select 1
         from public.business_partner_client_payments p
         where p.referral_id = old.id
           and p.verification_status = 'verified'
       ) then
      raise exception 'The agreed project fee is locked after a client payment has been verified. Record a documented refund or adjustment instead.';
    end if;
    new.converted_at := old.converted_at;
  end if;

  return new;
end;
$function$;

drop trigger if exists business_partner_initial_attribution_window_guard
  on public.business_partner_referrals;

create trigger business_partner_initial_attribution_window_guard
before update of status, accepted_at, agreed_project_fee, converted_at
on public.business_partner_referrals
for each row
execute function public.guard_business_partner_initial_attribution_window();
