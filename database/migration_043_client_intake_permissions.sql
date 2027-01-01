-- Granular client consent for the intake form and portfolio asset display.
alter table public.client_intakes
  add column if not exists portfolio_permission boolean not null default false,
  add column if not exists screenshots_permission boolean not null default false,
  add column if not exists brand_permission boolean not null default false,
  add column if not exists feedback_willing boolean not null default false;
alter table public.portfolio_projects
  add column if not exists screenshots_permission boolean not null default false,
  add column if not exists brand_permission boolean not null default false;
