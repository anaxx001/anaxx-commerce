-- ============================================================
-- ANAXX COMMERCE — Supabase PostgreSQL Schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- Extensions
create extension if not exists "pgcrypto";

-- Helper: updated_at trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 1. Site settings (single-row key/value store)
-- ------------------------------------------------------------
create table if not exists public.site_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
drop trigger if exists trg_site_settings_updated on public.site_settings;
create trigger trg_site_settings_updated before update on public.site_settings
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 2. Pages (for future multi-page expansion; site is single-page + sections)
-- ------------------------------------------------------------
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists trg_pages_updated on public.pages;
create trigger trg_pages_updated before update on public.pages
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 3. Sections (reusable, reorderable, visibility-controlled)
-- ------------------------------------------------------------
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  page_slug text not null default 'home',
  type text not null check (type in ('hero','text_image','services','portfolio','pricing','faq','testimonials','contact_cta','rich_text','how_it_works','about')),
  title text not null default '',
  subtitle text,
  content jsonb not null default '{}'::jsonb,
  layout text not null default 'centered',
  style_variant text not null default 'ivory' check (style_variant in ('ivory','sand','charcoal','bronze')),
  is_visible boolean not null default true,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_sections_page_order on public.sections(page_slug, sort_order);
drop trigger if exists trg_sections_updated on public.sections;
create trigger trg_sections_updated before update on public.sections
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 4. Services
-- ------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  icon text default 'store',
  image_url text,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_services_order on public.services(sort_order);
drop trigger if exists trg_services_updated on public.services;
create trigger trg_services_updated before update on public.services
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 5. Portfolio projects
-- ------------------------------------------------------------
create table if not exists public.portfolio_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text,
  description text,
  image_url text,
  project_url text,
  is_demo boolean not null default false,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_featured boolean not null default false,
  package_tier text check (package_tier is null or package_tier in ('Starter','Growth')),
  business_logo_url text,
  desktop_screenshot_url text,
  mobile_screenshot_url text,
  permission_confirmed boolean not null default false,
  screenshots_permission boolean not null default false,
  brand_permission boolean not null default false
);
create index if not exists idx_portfolio_order on public.portfolio_projects(sort_order);
drop trigger if exists trg_portfolio_updated on public.portfolio_projects;
create trigger trg_portfolio_updated before update on public.portfolio_projects
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 6. Pricing packages
-- ------------------------------------------------------------
create table if not exists public.pricing_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price text not null default 'Custom quote',
  description text,
  features jsonb not null default '[]'::jsonb,
  is_featured boolean not null default false,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_pricing_order on public.pricing_packages(sort_order);
drop trigger if exists trg_pricing_updated on public.pricing_packages;
create trigger trg_pricing_updated before update on public.pricing_packages
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 7. FAQs
-- ------------------------------------------------------------
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_faqs_order on public.faqs(sort_order);
drop trigger if exists trg_faqs_updated on public.faqs;
create trigger trg_faqs_updated before update on public.faqs
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 8. Testimonials
-- ------------------------------------------------------------
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text,
  quote text,
  rating int check (rating between 1 and 5),
  business_name text,
  avatar_url text,
  project_url text,
  permission_confirmed boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_testimonials_order on public.testimonials(sort_order);
drop trigger if exists trg_testimonials_updated on public.testimonials;
create trigger trg_testimonials_updated before update on public.testimonials
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 9. Navigation items
-- ------------------------------------------------------------
create table if not exists public.nav_items (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  url text not null,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_nav_order on public.nav_items(sort_order);
drop trigger if exists trg_nav_updated on public.nav_items;
create trigger trg_nav_updated before update on public.nav_items
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 10. Social links
-- ------------------------------------------------------------
create table if not exists public.social_links (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  url text not null,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_social_order on public.social_links(sort_order);
drop trigger if exists trg_social_updated on public.social_links;
create trigger trg_social_updated before update on public.social_links
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 11. Enquiries (private — anon can INSERT, only admin can SELECT)
-- ------------------------------------------------------------
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  business_type text,
  message text,
  status text not null default 'new' check (status in ('new','contacted','resolved')),
  created_at timestamptz not null default now()
);
create index if not exists idx_enquiries_created on public.enquiries(created_at desc);
create index if not exists idx_enquiries_status on public.enquiries(status);

-- ------------------------------------------------------------
-- 12. Admin allow-list (secure role strategy — NOT a client boolean)
-- ------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

-- ------------------------------------------------------------
-- 13. Content revisions (snapshot on publish — restore support)
-- ------------------------------------------------------------
create table if not exists public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  snapshot jsonb not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_revisions_entity on public.content_revisions(entity_type, entity_id, created_at desc);

-- ------------------------------------------------------------
-- 14. Storage bucket for public media
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;
