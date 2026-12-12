-- =====================================================================
-- migration_013_pack_internal.sql
--
-- Storage for the INTERNAL-ONLY documents from the client onboarding
-- pack. These were previously plain files under content/pack/internal/
-- on a static host, which meant anyone with the URL could read them:
-- a static site cannot gate a path by session. Moving the content into
-- Postgres with RLS is what actually makes them admin-only, because
-- the bytes no longer exist in the public build at all.
--
-- What goes in here (5 documents + the internal admin notes):
--   internal-application-review        the "DO NOT SEND" review block
--   internal-preview-tracker           the two preview windows
--   internal-publishing-gate           the seven pre-publish stops
--   internal-offboarding-checklist     steps after a closure request
--   internal-project-control-checklist Form 13, enquiry to launch
--   administration-notes               the eight internal rules
--
-- Access, and nothing more:
--   anon            -> no grant, no policy. A select returns zero rows
--                      (or permission denied), never content.
--   authenticated   -> grant, but RLS only lets is_admin() through.
--   everyone else   -> nothing.
--
-- Additive and idempotent: safe to run twice. No existing table,
-- column, policy or function is changed.
-- =====================================================================

create table if not exists public.pack_internal (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  title      text not null,
  body       jsonb not null,
  updated_at timestamptz not null default now()
);

-- No created_at: the documents are authored in the repo and seeded by
-- migration 014, so the only time that matters is when they last changed.

comment on table public.pack_internal is
  'Internal-only Anaxx pack documents. Admin readable via is_admin() only; no anon access.';

-- ---------- access control ----------
-- Both halves are needed: a GRANT decides whether the role may touch the
-- table at all, RLS decides which rows. Revoke explicitly so this works
-- even on projects that still hand anon default privileges.

alter table public.pack_internal enable row level security;

revoke all on public.pack_internal from anon;
grant select, insert, update, delete on public.pack_internal to authenticated;

drop policy if exists "pack internal admin all" on public.pack_internal;
create policy "pack internal admin all"
  on public.pack_internal for all
  to authenticated
  using (is_admin())
  with check (is_admin());

-- No anon policy on purpose. Zero rows for anonymous, forever, by design.

-- ---------- rollback ----------
-- Everything below is commented out: uncomment and run this block to undo
-- migration 013 completely. It drops only what this file created.
--
-- drop policy if exists "pack internal admin all" on public.pack_internal;
-- drop table if exists public.pack_internal;
--
-- (Dropping the table also drops its primary key index. No other table,
--  column, policy or function is affected either way.)
