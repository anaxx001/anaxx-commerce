alter table public.business_partners
  drop constraint if exists business_partners_tier_rate_integrity_check;

alter table public.business_partners
  add constraint business_partners_tier_rate_integrity_check
  check (
    (commission_tier='founding'
      and commission_rate=0.30
      and founding_sequence between 1 and 10)
    or
    (commission_tier='standard'
      and commission_rate=0.25
      and founding_sequence is null)
    or
    (commission_tier='strategic'
      and commission_rate>0
      and commission_rate<=0.35
      and founding_sequence is null)
  );

create unique index if not exists business_partners_founding_sequence_uidx
  on public.business_partners(founding_sequence)
  where founding_sequence is not null;
