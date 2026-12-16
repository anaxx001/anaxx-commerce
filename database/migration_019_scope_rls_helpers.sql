-- ANAXX Commerce migration 019: scope privileged RLS helpers to signed-in users.
-- Public storefront reads/inserts remain governed by their dedicated anon policies.

-- Policies that invoke is_admin() must not be assigned to PUBLIC.
alter policy "admin self read" on public.admin_users to authenticated;
alter policy "revisions admin all" on public.content_revisions to authenticated;
alter policy "enquiries admin all" on public.enquiries to authenticated;
alter policy "faqs admin all" on public.faqs to authenticated;
alter policy "nav admin all" on public.nav_items to authenticated;
alter policy "pages admin write" on public.pages to authenticated;
alter policy "portfolio admin all" on public.portfolio_projects to authenticated;
alter policy "pricing admin all" on public.pricing_packages to authenticated;
alter policy "sections admin all" on public.sections to authenticated;
alter policy "services admin all" on public.services to authenticated;
alter policy "settings admin write" on public.site_settings to authenticated;
alter policy "social admin all" on public.social_links to authenticated;
alter policy "store categories admin all" on public.store_categories to authenticated;
alter policy "store members admin all" on public.store_members to authenticated;
alter policy "store members own read" on public.store_members to authenticated;
alter policy "store products admin all" on public.store_products to authenticated;
alter policy "testimonials admin all" on public.testimonials to authenticated;
alter policy "stores admin all" on public.stores to authenticated;
alter policy "store categories member all" on public.store_categories to authenticated;
alter policy "store products member all" on public.store_products to authenticated;
alter policy "stores member read" on public.stores to authenticated;
alter policy "stores member update" on public.stores to authenticated;

-- These helpers are for authenticated RLS evaluation, not anonymous RPC.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
revoke all on function public.is_store_member(uuid) from public, anon;
grant execute on function public.is_store_member(uuid) to authenticated, service_role;

-- Hoist auth lookups out of per-row evaluation.
alter policy "admin self read" on public.admin_users
  using ((user_id = (select auth.uid())) or is_admin());
alter policy "store members own read" on public.store_members
  using (
    (user_id = (select auth.uid()))
    or (lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')))
    or is_admin()
  );

-- Keep one of two identical indexes on enquiries.created_at DESC.
drop index if exists public.idx_enquiries_created_desc;
