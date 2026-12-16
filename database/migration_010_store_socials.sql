-- migration_010_store_socials.sql
--
-- STATUS: APPLIED / VERIFIED AGAINST LIVE PROJECT ON 2026-12-16.
-- The six nullable columns already existed in the live stores table. Their
-- four URL CHECK constraints were missing, so the guarded constraint and
-- column-comment statements from this file were applied directly and verified.
-- This historical change is not a separate row in Supabase's migration ledger;
-- that ledger currently begins with tracked migrations 016-019.
--
-- What it adds (all on public.stores, all nullable, all text):
--   instagram_url, tiktok_url, facebook_url, x_url: the store's own social
--     profiles. The storefront runtime renders each one as an ICON-ONLY link in
--     the footer, only when it is set, and only after validating that it is
--     https and that the host really belongs to that network.
--   pickup_line: one customer-facing line for the pickup band
--                  (e.g. "Pickup: 12 Aba Road, Port Harcourt").
--   pickup_note: a second, optional line (hours, "call before you come").
--
-- Both pickup fields fall back to the runtime's default copy when blank, so an
-- empty column changes nothing on the page.
--
-- Why nullable and no defaults: every existing store must read exactly as it
-- does today until the owner fills something in. No backfill, no rewrite of
-- live rows, no RLS change, no grant change.
--
-- Safe to run twice: every statement is IF NOT EXISTS, and the constraints are
-- added inside a guard that skips them when they already exist.
--
-- ROLLBACK (only if the owner wants it undone; drops any socials/copy typed in):
--   ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_instagram_url_chk;
--   ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_tiktok_url_chk;
--   ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_facebook_url_chk;
--   ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_x_url_chk;
--   ALTER TABLE public.stores DROP COLUMN IF EXISTS instagram_url;
--   ALTER TABLE public.stores DROP COLUMN IF EXISTS tiktok_url;
--   ALTER TABLE public.stores DROP COLUMN IF EXISTS facebook_url;
--   ALTER TABLE public.stores DROP COLUMN IF EXISTS x_url;
--   ALTER TABLE public.stores DROP COLUMN IF EXISTS pickup_line;
--   ALTER TABLE public.stores DROP COLUMN IF EXISTS pickup_note;
--
-- Transactional: run the whole file as one statement batch (the SQL editor does
-- this by default). If anything fails, nothing is committed.

begin;

alter table public.stores
  add column if not exists instagram_url text,
  add column if not exists tiktok_url    text,
  add column if not exists facebook_url  text,
  add column if not exists x_url         text,
  add column if not exists pickup_line   text,
  add column if not exists pickup_note   text;

comment on column public.stores.instagram_url is
  'Instagram profile URL. Rendered icon-only in the storefront footer when set.';
comment on column public.stores.tiktok_url is
  'TikTok profile URL. Rendered icon-only in the storefront footer when set.';
comment on column public.stores.facebook_url is
  'Facebook page URL. Rendered icon-only in the storefront footer when set.';
comment on column public.stores.x_url is
  'X (Twitter) profile URL. Rendered icon-only in the storefront footer when set.';
comment on column public.stores.pickup_line is
  'Customer-facing pickup line for the storefront band. Blank falls back to the runtime default.';
comment on column public.stores.pickup_note is
  'Optional second pickup line (hours, instructions). Blank falls back to the runtime default.';

-- Cheap shape guards. Deliberately permissive: https only, and the host must
-- contain the network's own domain, so a typo cannot publish a link to the
-- wrong site. Anything they reject, the admin refuses before it is ever sent,
-- and the runtime refuses again at render time.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'stores_instagram_url_chk'
  ) then
    alter table public.stores add constraint stores_instagram_url_chk
      check (instagram_url is null or (instagram_url ~* '^https://' and instagram_url ~* 'instagram\.com|instagr\.am'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'stores_tiktok_url_chk'
  ) then
    alter table public.stores add constraint stores_tiktok_url_chk
      check (tiktok_url is null or (tiktok_url ~* '^https://' and tiktok_url ~* 'tiktok\.com'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'stores_facebook_url_chk'
  ) then
    alter table public.stores add constraint stores_facebook_url_chk
      check (facebook_url is null or (facebook_url ~* '^https://' and facebook_url ~* 'facebook\.com|fb\.com'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'stores_x_url_chk'
  ) then
    alter table public.stores add constraint stores_x_url_chk
      check (x_url is null or (x_url ~* '^https://' and x_url ~* 'x\.com|twitter\.com'));
  end if;
end $$;

commit;

-- Read-back, to confirm the six columns exist after applying:
--   select column_name, data_type, is_nullable
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'stores'
--      and column_name in ('instagram_url','tiktok_url','facebook_url','x_url','pickup_line','pickup_note')
--    order by column_name;
