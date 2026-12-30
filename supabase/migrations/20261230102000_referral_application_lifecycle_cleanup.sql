alter table public.referrers
  add column if not exists agreement_version text,
  add column if not exists agreement_accepted_at timestamptz,
  add column if not exists agreement_text_snapshot text;

update public.referrers r
set agreement_version = coalesce(r.agreement_version, a.agreement_version),
    agreement_accepted_at = coalesce(r.agreement_accepted_at, a.agreement_accepted_at),
    agreement_text_snapshot = coalesce(r.agreement_text_snapshot, a.agreement_text_snapshot)
from public.referral_applications a
where r.application_id = a.id
  and (r.agreement_version is null or r.agreement_accepted_at is null or r.agreement_text_snapshot is null);

delete from public.referral_applications
where status in ('approved','rejected');