-- Client portfolio and review publication permissions.
alter table public.portfolio_projects
  add column if not exists package_tier text,
  add column if not exists business_logo_url text,
  add column if not exists desktop_screenshot_url text,
  add column if not exists mobile_screenshot_url text,
  add column if not exists permission_confirmed boolean not null default false;
alter table public.portfolio_projects drop constraint if exists portfolio_projects_package_tier_check;
alter table public.portfolio_projects add constraint portfolio_projects_package_tier_check
  check (package_tier is null or package_tier in ('Starter','Growth'));
alter table public.testimonials
  add column if not exists business_name text,
  add column if not exists avatar_url text,
  add column if not exists project_url text,
  add column if not exists permission_confirmed boolean not null default false;
alter table public.testimonials alter column status set default 'draft';
drop policy if exists "portfolio public read" on public.portfolio_projects;
create policy "portfolio public read" on public.portfolio_projects
  for select using (status = 'published' and (is_demo = true or (is_demo = false and permission_confirmed = true)));
drop policy if exists "testimonials public read" on public.testimonials;
create policy "testimonials public read" on public.testimonials
  for select using (status = 'published' and permission_confirmed = true);
