-- =====================================================================
-- migration_015_vendor_applications.sql
--
-- Storage for the PUBLIC vendor application form at /apply.
--
-- This is the inbound route: a business that found Anaxx on its own opens
-- the site, presses "Apply to sell" and sends an application. It is
-- deliberately separate from migration 012's client_intakes, which is the
-- private link the owner sends one business at a time after a deal.
-- Two tables, two routes, two review lists.
--
-- A submission is ONLY a row in here. It never creates a store, an
-- account, a product or a vendor row, and it never touches the public
-- site. The owner reads the rows in /admin and decides by hand.
--
-- Additive and idempotent: safe to run twice. Nothing existing is
-- altered, no other table is created or changed, and no other table's
-- RLS is touched.
-- =====================================================================

create table if not exists public.vendor_applications (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),

  -- who is applying
  contact_name   text not null,
  business_name  text not null,
  email          text,
  whatsapp       text not null,

  -- what they do
  category       text,
  description    text,

  -- where they already show up online
  instagram_url  text,
  tiktok_url     text,
  facebook_url   text,
  other_link     text,

  -- what they want
  preferred_plan text,

  -- owner-side tracking
  status         text not null default 'new',
  source         text not null default 'inbound',

  constraint vendor_applications_status_check
    check (status in ('new', 'contacted', 'approved', 'rejected')),
  constraint vendor_applications_contact_name_not_blank
    check (length(btrim(contact_name)) > 0),
  constraint vendor_applications_business_name_not_blank
    check (length(btrim(business_name)) > 0),
  constraint vendor_applications_whatsapp_not_blank
    check (length(btrim(whatsapp)) > 0)
);

-- The admin list reads newest first, always. One index for that.
create index if not exists vendor_applications_created_at_idx
  on public.vendor_applications (created_at desc);

create index if not exists vendor_applications_status_idx
  on public.vendor_applications (status);

-- No updated_at column on purpose: the only thing that changes after a
-- submission is status, same reasoning as migration 012.

-- ---------- access control ----------
-- Three rules, and nothing more:
--   anon (the public /apply form) -> INSERT only, forced to status 'new'
--                              and source 'inbound'. No select, no update,
--                              no delete, so a visitor can never read back
--                              what they sent, list other applications, or
--                              flip an application to 'approved'.
--   admin (is_admin())        -> full access, for the /admin review list.
--   everyone else             -> nothing. No policy means no access.

alter table public.vendor_applications enable row level security;

grant insert on public.vendor_applications to anon;
grant select, insert, update, delete on public.vendor_applications to authenticated;

drop policy if exists "vendor applications anon insert" on public.vendor_applications;
create policy "vendor applications anon insert"
  on public.vendor_applications for insert
  to anon
  with check (status = 'new' and source = 'inbound');

drop policy if exists "vendor applications admin all" on public.vendor_applications;
create policy "vendor applications admin all"
  on public.vendor_applications for all
  to authenticated
  using (is_admin())
  with check (is_admin());

-- ---------- rollback ----------
-- Everything below is commented out: uncomment and run this block to undo
-- migration 015 completely. It drops only what this file created.
--
-- drop policy if exists "vendor applications admin all" on public.vendor_applications;
-- drop policy if exists "vendor applications anon insert" on public.vendor_applications;
-- drop table if exists public.vendor_applications;
--
-- (Dropping the table also drops its two indexes. No other table, column,
--  policy or function is affected either way.)
