-- Storefront customer reviews managed privately by each store owner.
-- Reviews are entered by the vendor after receiving customer feedback and confirming
-- permission to publish. Public visitors can only read approved published rows.
create table if not exists public.store_reviews (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_name text not null,
  quote text not null,
  rating integer null,
  photo_url text null,
  review_date date null,
  permission_confirmed boolean not null default false,
  status text not null default 'draft',
  sort_order integer not null default 0,
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_reviews_customer_name_length check (char_length(btrim(customer_name)) between 1 and 120),
  constraint store_reviews_quote_length check (char_length(btrim(quote)) between 8 and 1500),
  constraint store_reviews_rating_range check (rating is null or rating between 1 and 5),
  constraint store_reviews_status_check check (status in ('draft','published'))
);

create index if not exists idx_store_reviews_public_order
  on public.store_reviews (store_id, status, permission_confirmed, sort_order, created_at desc);

alter table public.store_reviews enable row level security;

drop policy if exists "store reviews public read" on public.store_reviews;
create policy "store reviews public read"
  on public.store_reviews for select to anon, authenticated
  using (status = 'published' and permission_confirmed = true);

drop policy if exists "store reviews admin all" on public.store_reviews;
create policy "store reviews admin all"
  on public.store_reviews for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "store reviews member all" on public.store_reviews;
create policy "store reviews member all"
  on public.store_reviews for all to authenticated
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

grant select on public.store_reviews to anon, authenticated;
grant insert, update, delete on public.store_reviews to authenticated;

create or replace function public.set_store_reviews_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_store_reviews_updated_at on public.store_reviews;
create trigger set_store_reviews_updated_at
before update on public.store_reviews
for each row execute function public.set_store_reviews_updated_at();

revoke all on function public.set_store_reviews_updated_at() from public, anon, authenticated;
