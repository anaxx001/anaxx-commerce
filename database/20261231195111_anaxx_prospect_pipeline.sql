-- Supabase migration: anaxx_prospect_pipeline
-- Applied to project rartqeehwlaonuwibrzf on 2026-12-31.
-- Private Anaxx-owned prospect pipeline. Separate from public enquiries,
-- client intakes, vendor applications, affiliate referrals and business
-- referral-partner records.

create table if not exists public.prospects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  business_name text not null check (length(btrim(business_name)) between 2 and 180),
  contact_name text,
  category text,
  country text,
  city_state text,
  website_url text,
  public_profile_url text,
  email text,
  whatsapp text,
  source text not null default 'manual'
    check (source in ('manual', 'public_research', 'website_enquiry', 'other')),
  status text not null default 'researching'
    check (status in ('researching', 'ready_to_contact', 'contacted', 'replied', 'interested', 'follow_up', 'quoted', 'won', 'lost')),
  last_contacted_at timestamptz,
  next_follow_up_at date,
  response_summary text,
  next_action text,
  notes text
);

create index if not exists prospects_status_idx
  on public.prospects (status);
create index if not exists prospects_follow_up_idx
  on public.prospects (next_follow_up_at)
  where next_follow_up_at is not null;
create index if not exists prospects_created_at_idx
  on public.prospects (created_at desc);

comment on table public.prospects is
  'Private Anaxx-owned prospect tracker. Separate from public enquiries, client intakes and all referral-programme records.';

alter table public.prospects enable row level security;
revoke all on public.prospects from anon;
grant select, insert, update, delete on public.prospects to authenticated;

drop policy if exists "prospects admin all" on public.prospects;
create policy "prospects admin all"
  on public.prospects for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
