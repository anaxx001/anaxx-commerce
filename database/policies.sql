-- ============================================================
-- ANAXX COMMERCE — Row Level Security Policies
-- Run AFTER schema.sql in Supabase SQL Editor.
-- Principle: public reads ONLY published rows; only the
-- authenticated administrator (in admin_users) can write.
-- ============================================================

-- Enable RLS on all tables
alter table public.site_settings enable row level security;
alter table public.pages enable row level security;
alter table public.sections enable row level security;
alter table public.services enable row level security;
alter table public.portfolio_projects enable row level security;
alter table public.pricing_packages enable row level security;
alter table public.faqs enable row level security;
alter table public.testimonials enable row level security;
alter table public.nav_items enable row level security;
alter table public.social_links enable row level security;
alter table public.enquiries enable row level security;
alter table public.admin_users enable row level security;
alter table public.content_revisions enable row level security;

-- ---------- site_settings ----------
drop policy if exists "settings public read" on public.site_settings;
create policy "settings public read" on public.site_settings
  for select using (true);
drop policy if exists "settings admin write" on public.site_settings;
create policy "settings admin write" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- pages ----------
drop policy if exists "pages public read" on public.pages;
create policy "pages public read" on public.pages
  for select using (status = 'published');
drop policy if exists "pages admin write" on public.pages;
create policy "pages admin write" on public.pages
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- sections ----------
drop policy if exists "sections public read" on public.sections;
create policy "sections public read" on public.sections
  for select using (status = 'published' and is_visible = true);
drop policy if exists "sections admin all" on public.sections;
create policy "sections admin all" on public.sections
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- services ----------
drop policy if exists "services public read" on public.services;
create policy "services public read" on public.services
  for select using (status = 'published');
drop policy if exists "services admin all" on public.services;
create policy "services admin all" on public.services
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- portfolio ----------
drop policy if exists "portfolio public read" on public.portfolio_projects;
create policy "portfolio public read" on public.portfolio_projects
  for select using (status = 'published' and (is_demo = true or (is_demo = false and permission_confirmed = true)));
drop policy if exists "portfolio admin all" on public.portfolio_projects;
create policy "portfolio admin all" on public.portfolio_projects
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- pricing ----------
drop policy if exists "pricing public read" on public.pricing_packages;
create policy "pricing public read" on public.pricing_packages
  for select using (status = 'published');
drop policy if exists "pricing admin all" on public.pricing_packages;
create policy "pricing admin all" on public.pricing_packages
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- faqs ----------
drop policy if exists "faqs public read" on public.faqs;
create policy "faqs public read" on public.faqs
  for select using (status = 'published');
drop policy if exists "faqs admin all" on public.faqs;
create policy "faqs admin all" on public.faqs
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- testimonials ----------
drop policy if exists "testimonials public read" on public.testimonials;
create policy "testimonials public read" on public.testimonials
  for select using (status = 'published' and permission_confirmed = true);
drop policy if exists "testimonials admin all" on public.testimonials;
create policy "testimonials admin all" on public.testimonials
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- nav ----------
drop policy if exists "nav public read" on public.nav_items;
create policy "nav public read" on public.nav_items
  for select using (status = 'published');
drop policy if exists "nav admin all" on public.nav_items;
create policy "nav admin all" on public.nav_items
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- social ----------
drop policy if exists "social public read" on public.social_links;
create policy "social public read" on public.social_links
  for select using (status = 'published');
drop policy if exists "social admin all" on public.social_links;
create policy "social admin all" on public.social_links
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- enquiries: anon INSERT only, admin full ----------
drop policy if exists "enquiries anon insert" on public.enquiries;
create policy "enquiries anon insert" on public.enquiries
  for insert with check (true);
drop policy if exists "enquiries admin all" on public.enquiries;
create policy "enquiries admin all" on public.enquiries
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- admin_users: self-read + admin read ----------
drop policy if exists "admin self read" on public.admin_users;
create policy "admin self read" on public.admin_users
  for select using (user_id = auth.uid() or public.is_admin());

-- ---------- revisions: admin only ----------
drop policy if exists "revisions admin all" on public.content_revisions;
create policy "revisions admin all" on public.content_revisions
  for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================
-- Storage policies for bucket 'media' (public read, admin write)
-- ============================================================
drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects
  for select using (bucket_id = 'media');

drop policy if exists "media admin insert" on storage.objects;
create policy "media admin insert" on storage.objects
  for insert with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "media admin update" on storage.objects;
create policy "media admin update" on storage.objects
  for update using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete" on storage.objects
  for delete using (bucket_id = 'media' and public.is_admin());
