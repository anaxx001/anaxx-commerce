-- ============================================================
-- ANAXX COMMERCE — Migration 002: Refinements (v2)
-- Non-destructive. Safe to run on existing projects.
-- Adds global design-control settings + verifies RLS.
-- Run in: Supabase Dashboard → SQL Editor
-- ============================================================

-- 1. Design-control defaults (key/value — no schema change needed)
insert into public.site_settings (key, value) values
('brand_primary', '#1C1B18'),
('brand_secondary', '#A67C44'),
('brand_accent', '#C9A96A'),
('brand_bg', '#FAF7F1'),
('brand_surface', '#FFFFFF'),
('heading_font', 'serif'),
('body_font', 'sans'),
('button_style', 'pill'),
('border_radius', '20')
on conflict (key) do nothing;

-- 2. Ensure sections.content exists (used for text_image / rich_text body + image)
alter table public.sections add column if not exists content jsonb not null default '{}'::jsonb;

-- 3. Helpful index for enquiry rate-limit checks (admin view)
create index if not exists idx_enquiries_created_desc on public.enquiries(created_at desc);

-- 4. Re-assert RLS enabled (idempotent)
alter table public.site_settings enable row level security;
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

-- 5. Verify storage bucket exists (public read, admin write via policies.sql)
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

-- NOTE: No service-role key is used anywhere. RLS policies from policies.sql
-- remain the security boundary. Re-run policies.sql if you changed policies.
