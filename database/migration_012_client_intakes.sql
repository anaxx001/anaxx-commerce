-- =====================================================================
-- migration_012_client_intakes.sql
--
-- Storage for the direct-outreach client intake form at /intake.
--
-- This is the form the owner sends ONE link to a business he is already
-- talking to on WhatsApp, after a deal is secured. It is deliberately not
-- the public /apply vendor-application route: that one is for strangers
-- who find Anaxx, this one arrives as a personal message.
--
-- A submission is ONLY a row in here. Submitting never creates a store,
-- never creates an account, never creates a vendor row and never touches
-- the public site. The owner reads the rows in /admin and decides what
-- happens next by hand.
--
-- Additive and idempotent: safe to run twice. Nothing existing is altered,
-- no other table is created or changed, and no other table's RLS is
-- touched.
-- =====================================================================

create table if not exists public.client_intakes (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),

  -- who is asking
  business_name  text not null,
  contact_name   text not null,
  whatsapp       text not null,
  email          text,
  city_state     text,

  -- what they do
  category       text,
  sells          text not null,
  channels       text[] not null default '{}',
  products_count text,

  -- what they want
  needs          text,
  has_logo       boolean,
  has_domain     boolean,
  domain_name    text,
  preferred_plan text,
  notes          text,

  -- owner-side tracking
  status         text not null default 'new',
  source         text not null default 'direct',

  constraint client_intakes_status_check
    check (status in ('new', 'contacted', 'quoted', 'won', 'lost')),
  constraint client_intakes_business_name_not_blank
    check (length(btrim(business_name)) > 0),
  constraint client_intakes_contact_name_not_blank
    check (length(btrim(contact_name)) > 0),
  constraint client_intakes_whatsapp_not_blank
    check (length(btrim(whatsapp)) > 0)
);

-- The admin list reads newest first, always. One index for that.
create index if not exists client_intakes_created_at_idx
  on public.client_intakes (created_at desc);

create index if not exists client_intakes_status_idx
  on public.client_intakes (status);

-- No updated_at column on purpose: the only thing that changes after a
-- submission is status, and a trigger would need set_updated_at() plus a
-- column that nothing reads. Keep the table as small as its job.

-- ---------- access control ----------
-- Three rules, and nothing more:
--   anon (the public form)  -> INSERT only, forced to status 'new' and
--                              source 'direct'. No select, no update, no
--                              delete, so a submitter can never read back
--                              what they wrote, list other submissions,
--                              or change a lead's status.
--   admin (is_admin())      -> full access, for the /admin review list.
--   everyone else           -> nothing. No policy means no access.

alter table public.client_intakes enable row level security;

grant insert on public.client_intakes to anon;
grant select, insert, update, delete on public.client_intakes to authenticated;

drop policy if exists "client intakes anon insert" on public.client_intakes;
create policy "client intakes anon insert"
  on public.client_intakes for insert
  to anon
  with check (status = 'new' and source = 'direct');

drop policy if exists "client intakes admin all" on public.client_intakes;
create policy "client intakes admin all"
  on public.client_intakes for all
  to authenticated
  using (is_admin())
  with check (is_admin());

-- ---------- rollback ----------
-- Everything below is commented out: uncomment and run this block to undo
-- migration 012 completely. It drops only what this file created.
--
-- drop policy if exists "client intakes admin all" on public.client_intakes;
-- drop policy if exists "client intakes anon insert" on public.client_intakes;
-- drop table if exists public.client_intakes;
--
-- (Dropping the table also drops its two indexes. No other table, column,
--  policy or function is affected either way.)
