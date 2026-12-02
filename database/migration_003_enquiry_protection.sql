-- ============================================================
-- ANAXX COMMERCE — Migration 003: Server-side enquiry protection
-- Non-destructive. Run in Supabase SQL Editor.
--
-- Why this exists: browser localStorage throttling can be bypassed
-- by anyone. This Postgres trigger enforces limits server-side on
-- every INSERT, regardless of client. Combined with the honeypot
-- and validation in public.js, it provides practical spam mitigation
-- within the Cloudflare Pages + Supabase architecture (no extra
-- paid services required).
--
-- For stronger bot protection, optionally add Cloudflare Turnstile
-- (free) to the form and verify it in a Supabase Edge Function —
-- see README §9. The trigger below works without it.
-- ============================================================

-- Server-side rate limit: max 3 enquiries per email per hour,
-- max 30 enquiries total per hour (volume guard).
create or replace function public.check_enquiry_rate()
returns trigger language plpgsql security definer as $$
declare
  email_count int;
  total_count int;
begin
  -- Per-email limit (only when email provided)
  if new.email is not null and new.email <> '' then
    select count(*) into email_count
    from public.enquiries
    where lower(email) = lower(new.email)
      and created_at > now() - interval '1 hour';
    if email_count >= 3 then
      raise exception 'Too many enquiries from this email. Please try again later.';
    end if;
  end if;

  -- Global volume guard
  select count(*) into total_count
  from public.enquiries
  where created_at > now() - interval '1 hour';
  if total_count >= 30 then
    raise exception 'Enquiry volume limit reached. Please try again later.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enquiry_rate on public.enquiries;
create trigger trg_enquiry_rate
  before insert on public.enquiries
  for each row execute function public.check_enquiry_rate();

-- Length guards enforced server-side as well (defence in depth)
-- (kept as CHECK constraints so direct API inserts are also validated)
alter table public.enquiries
  add constraint chk_enquiry_name_len check (char_length(name) between 2 and 120),
  add constraint chk_enquiry_message_len check (char_length(message) between 10 and 3000);
