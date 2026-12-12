-- ============================================================
-- Migration 010 — store socials + editable pickup copy
--
-- STATUS: PROPOSED, AWAITING THE OWNER'S APPROVAL. Not applied. The admin
-- ships tolerant of these columns being absent: when PostgREST answers 400 the
-- admin re-reads the stores table without this optional tier, so the Stores
-- view keeps working either way.
--
-- Additive, idempotent and nullable: every column is text, every one may be
-- NULL, no existing row is rewritten, no policy or grant changes.
-- Nothing here is required for a store to render; the shared runtime
-- (anaxx001/anaxx-storefront-runtime) already falls back to today's defaults
-- when these are missing or blank.
--
--   instagram_url  https://instagram.com/<handle>   footer icon, blank = hidden
--   tiktok_url     https://tiktok.com/@<handle>
--   facebook_url   https://facebook.com/<page>
--   x_url          https://x.com/<handle>
--   pickup_line    "Pickup: 12 Aba Road, Port Harcourt"
--   pickup_note    "Weekdays 10am to 6pm, call before you come."
--
-- Host correctness for the four socials is enforced in the admin form and
-- re-checked by the runtime before a URL becomes a tappable link, so no check
-- constraint is added here (a bad host can never render, and a constraint
-- would only block edits on drift).
--
-- ROLLBACK (run only if this migration must be undone):
--   alter table public.stores drop column if exists instagram_url;
--   alter table public.stores drop column if exists tiktok_url;
--   alter table public.stores drop column if exists facebook_url;
--   alter table public.stores drop column if exists x_url;
--   alter table public.stores drop column if exists pickup_line;
--   alter table public.stores drop column if exists pickup_note;
-- ============================================================

alter table public.stores add column if not exists instagram_url text;
alter table public.stores add column if not exists tiktok_url    text;
alter table public.stores add column if not exists facebook_url  text;
alter table public.stores add column if not exists x_url         text;
alter table public.stores add column if not exists pickup_line   text;
alter table public.stores add column if not exists pickup_note   text;
