-- ============================================================================
-- ANAXX COMMERCE — migration_005_grants.sql
-- ============================================================================
-- WHY THIS EXISTS
--
-- Row Level Security decides WHICH ROWS a role may see. It does not decide
-- whether the role may touch the table at all — that is a plain SQL GRANT.
-- Both are required.
--
-- Newer Supabase projects no longer hand the anon / authenticated roles table
-- privileges automatically. On this project they were missing, so every read
-- from the website came back as:
--     permission denied for table site_settings
-- even though the RLS policies were correct.
--
-- This file grants the minimum the site needs:
--   anon          -> read the public content tables, insert an enquiry
--   authenticated -> read everything, plus write (RLS still limits those
--                    writes to rows the is_admin() policies allow)
--
-- RLS is still the real gate. These grants only open the door to the table.
-- Safe to run more than once: GRANT is idempotent.
-- ============================================================================

-- Public content: readable by anonymous visitors.
grant select on public.site_settings        to anon, authenticated;
grant select on public.pages                to anon, authenticated;
grant select on public.sections             to anon, authenticated;
grant select on public.services             to anon, authenticated;
grant select on public.portfolio_projects   to anon, authenticated;
grant select on public.pricing_packages     to anon, authenticated;
grant select on public.faqs                 to anon, authenticated;
grant select on public.testimonials         to anon, authenticated;
grant select on public.nav_items            to anon, authenticated;
grant select on public.social_links         to anon, authenticated;

-- Enquiries: visitors send them, admin manages them.
grant insert on public.enquiries to anon, authenticated;
grant select, update, delete on public.enquiries to authenticated;

-- Admin allow-list: a signed-in user reads their own row to prove admin status.
grant select on public.admin_users to authenticated;

-- Admin-managed content (writes are still gated by the is_admin() RLS policies).
grant insert, update, delete on public.site_settings      to authenticated;
grant insert, update, delete on public.pages              to authenticated;
grant insert, update, delete on public.sections           to authenticated;
grant insert, update, delete on public.services           to authenticated;
grant insert, update, delete on public.portfolio_projects to authenticated;
grant insert, update, delete on public.pricing_packages   to authenticated;
grant insert, update, delete on public.faqs               to authenticated;
grant insert, update, delete on public.testimonials       to authenticated;
grant insert, update, delete on public.nav_items          to authenticated;
grant insert, update, delete on public.social_links       to authenticated;
grant insert, update, delete on public.content_revisions  to authenticated;

-- Storage: media bucket reads are public, writes are admin-only via RLS.
grant select on storage.objects to anon, authenticated;
grant insert, update, delete on storage.objects to authenticated;

-- Done. Verify with:
--   select grantee, table_name, string_agg(privilege_type, ',') from
--     information_schema.role_table_grants
--    where table_schema = 'public' and grantee in ('anon','authenticated')
--    group by 1,2 order by 1,2;
