-- Referrer lifecycle: preserve historical attribution when a partner is removed.
alter table public.referrers
  drop constraint if exists referrers_status_check;

alter table public.referrers
  add constraint referrers_status_check
  check (status in ('active','paused','removed'));

alter table public.referrers
  add column if not exists removed_at timestamptz,
  add column if not exists removed_reason text;

create or replace function public.prevent_referrer_delete_with_history()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from public.referral_leads l
    where l.referral_code = old.referral_code
  ) then
    raise exception 'This referrer has referral history. Remove the partner instead of deleting the record.';
  end if;
  return old;
end;
$$;

drop trigger if exists prevent_referrer_delete_with_history on public.referrers;
create trigger prevent_referrer_delete_with_history
before delete on public.referrers
for each row execute function public.prevent_referrer_delete_with_history();

comment on column public.referrers.removed_at is 'Timestamp when an administrator permanently ended this referral partnership; historical records are retained.';
comment on column public.referrers.removed_reason is 'Administrative reason for removing the referral partner.';
