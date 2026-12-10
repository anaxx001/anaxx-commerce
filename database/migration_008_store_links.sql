-- ============================================================
-- Migration 008 — store links (the real storefront lives elsewhere)
-- Additive and idempotent: safe to run more than once.
--
-- The owner builds each customer's storefront himself (a static template
-- deployed to Cloudflare Pages), then registers it here. So a store row
-- needs to know where that live site actually is.
--
--   live_url          https://velora-starter.pages.dev      (the link he hands over)
--   repo_url          optional GitHub repo for that store
--   cloudflare_project optional Cloudflare Pages project name
--   customer_name     who the store belongs to
--   tier              which pack he sold (e.g. Starter / Growth)
--   notes             free text for himself
--
-- Nothing here changes existing rows, policies or the public storefront.
-- ============================================================

alter table public.stores add column if not exists live_url           text;
alter table public.stores add column if not exists repo_url           text;
alter table public.stores add column if not exists cloudflare_project text;
alter table public.stores add column if not exists customer_name      text;
alter table public.stores add column if not exists tier              text;
alter table public.stores add column if not exists notes             text;

-- Bound the shape of a live link so a typo cannot become a broken "Open".
-- (soft: only rejects obvious nonsense, never rewrites data)
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'stores_live_url_shape'
       and conrelid = 'public.stores'::regclass
  ) then
    alter table public.stores
      add constraint stores_live_url_shape
      check (live_url is null or live_url ~* '^https?://[^[:space:]]+$');
  end if;
end $$;

-- ---------- verify (run after the migration) ----------
-- select column_name, data_type from information_schema.columns
--  where table_schema='public' and table_name='stores'
--    and column_name in ('live_url','repo_url','cloudflare_project','customer_name','tier','notes');
