-- 037: contact validation for business partner applications and referrals.
-- The business_partner_* objects were created outside this repo, so this migration
-- is written to be safe to run on an existing database (additive trigger, no rewrite).
--
-- Apply in the Supabase SQL editor (service role) for project rartqeehwlaonuwibrzf.
-- Until it is applied, the client-side check in business-partners-public.js and the
-- pattern attribute on the form are the only guards on the phone field.

create or replace function public.business_partner_contact_guard()
returns trigger
language plpgsql
as $$
declare
  digits text;
  em text;
begin
  new.whatsapp := btrim(coalesce(new.whatsapp, ''));
  digits := regexp_replace(new.whatsapp, '[^0-9]', '', 'g');

  if new.whatsapp = '' then
    raise exception 'Enter a reachable phone or WhatsApp number.' using errcode = '22023';
  end if;

  if new.whatsapp !~ '^[+()0-9][0-9 ()+\-]{6,19}$'
     or length(digits) < 7
     or length(digits) > 15 then
    raise exception 'That phone or WhatsApp number is not valid. Use digits with an optional leading +, for example 0803 555 0142 or +234 803 555 0142.'
      using errcode = '22023';
  end if;

  em := lower(btrim(coalesce(new.email, '')));
  if em = '' or em !~ '^[^[:space:]@]+@[^[:space:]@]+\.[A-Za-z]{2,}$' then
    raise exception 'That email address is not valid.' using errcode = '22023';
  end if;
  new.email := em;

  return new;
end;
$$;

drop trigger if exists business_partner_applications_contact_guard on public.business_partner_applications;
create trigger business_partner_applications_contact_guard
  before insert or update of whatsapp, email on public.business_partner_applications
  for each row execute function public.business_partner_contact_guard();

-- Referred businesses submitted from the partner portal.
do $$
begin
  if to_regclass('public.business_partner_referrals') is not null then
    drop trigger if exists business_partner_referrals_contact_guard on public.business_partner_referrals;
    create trigger business_partner_referrals_contact_guard
      before insert or update of whatsapp, email on public.business_partner_referrals
      for each row execute function public.business_partner_contact_guard();
  end if;
end;
$$;

-- Duplicate protection: the same partner cannot introduce the same business twice
-- while that lead is still open. Additive and idempotent.
create unique index if not exists business_partner_referrals_open_lead_uidx
  on public.business_partner_referrals (partner_id, lower(btrim(business_name)))
  where status in ('new', 'open', 'contacted', 'in_review', 'pending');
