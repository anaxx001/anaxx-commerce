-- ============================================================
-- Migration 007 — per-vendor accounts (store_members)
-- Additive and idempotent: safe to run more than once.
--
-- What it does
--   1. public.store_members links an auth user to exactly one store.
--   2. RLS on store_members: a member reads her own rows, admin reads all.
--   3. stores / store_products get a second set of policies so a signed-in
--      member can read and edit ONLY her own store's rows.
--      The existing anon public-read policies are left untouched.
--   4. claim_store_invite(): a signed-in user takes an invite row that was
--      pre-created for her email. This is how a vendor gets access without
--      anyone holding a service_role key.
--   5. Storage: signed-in vendors may upload product images under stores/.
--
-- Nothing here creates auth users. The admin creates the membership row by
-- email, the vendor signs up herself with that email, and the row is claimed.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. table ----------
create table if not exists public.store_members (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete cascade,
  email      text not null,
  role       text not null default 'owner',
  created_at timestamptz not null default now(),
  constraint store_members_role_check check (role in ('owner', 'staff'))
);

-- one membership row per (store, user); user_id stays null while invited
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'store_members_store_id_user_id_key'
       and conrelid = 'public.store_members'::regclass
  ) then
    alter table public.store_members
      add constraint store_members_store_id_user_id_key unique (store_id, user_id);
  end if;
end $$;

-- one invite per email per store, case-insensitive (stops duplicate invites)
create unique index if not exists store_members_store_email_key
  on public.store_members (store_id, lower(email));

create index if not exists store_members_user_id_idx on public.store_members (user_id);
create index if not exists store_members_email_idx   on public.store_members (lower(email));

-- ---------- 2. helper: is the caller a member of this store? ----------
-- SECURITY DEFINER so the policy on store_members does not recurse when
-- stores/store_products policies call it.
create or replace function public.is_store_member(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $fn$
  select exists (
    select 1
      from public.store_members m
     where m.store_id = p_store_id
       and m.user_id  = auth.uid()
  );
$fn$;

-- anon also needs EXECUTE: the member policies are evaluated for every role,
-- and a missing grant makes a plain public storefront read fail outright.
-- For anon the function just returns false (auth.uid() is null).
revoke all on function public.is_store_member(uuid) from public;
grant execute on function public.is_store_member(uuid) to anon, authenticated, service_role;

-- ---------- 3. claim an invite ----------
-- Called by vendor.html right after sign-in. Links the invite row that was
-- created for this user's email. Returns how many memberships were claimed.
create or replace function public.claim_store_invite()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_count integer := 0;
begin
  if v_uid is null or v_email = '' then
    return 0;
  end if;

  update public.store_members m
     set user_id = v_uid
   where m.user_id is null
     and lower(m.email) = v_email
     and not exists (
       select 1 from public.store_members x
        where x.store_id = m.store_id
          and x.user_id  = v_uid
     );

  get diagnostics v_count = row_count;
  return v_count;
end;
$fn$;

revoke all on function public.claim_store_invite() from public;
grant execute on function public.claim_store_invite() to authenticated, service_role;

-- ---------- 4. RLS on store_members ----------
alter table public.store_members enable row level security;

drop policy if exists "store members own read" on public.store_members;
create policy "store members own read" on public.store_members
  for select
  using (
    user_id = auth.uid()
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.is_admin()
  );

drop policy if exists "store members admin all" on public.store_members;
create policy "store members admin all" on public.store_members
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- 5. policies on stores ----------
-- Existing "stores public read" (status = 'live') and "stores admin all"
-- are deliberately left exactly as they were.
drop policy if exists "stores member read" on public.stores;
create policy "stores member read" on public.stores
  for select
  using (public.is_store_member(id));

drop policy if exists "stores member update" on public.stores;
create policy "stores member update" on public.stores
  for update
  using (public.is_store_member(id))
  with check (public.is_store_member(id));

-- Deliberate omissions: no member INSERT (a vendor cannot create a store
-- she is already a member of) and no member DELETE (deleting the store row
-- cascades away every product, so store deletion stays admin-only).

-- ---------- 6. policies on store_products ----------
-- Existing "store products public read" and "store products admin all"
-- are left exactly as they were.
drop policy if exists "store products member all" on public.store_products;
create policy "store products member all" on public.store_products
  for all
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

-- ---------- 7. grants ----------
grant select                         on public.store_members to authenticated;
grant insert, update, delete         on public.store_members to authenticated;

-- Vendors need to upload product images. Only inside the stores/ folder of
-- the media bucket; the admin policies above still work as before.
drop policy if exists "media vendor insert" on storage.objects;
create policy "media vendor insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = 'stores');

drop policy if exists "media vendor update" on storage.objects;
create policy "media vendor update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = 'stores')
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = 'stores');

drop policy if exists "media vendor delete" on storage.objects;
create policy "media vendor delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = 'stores');

-- ---------- verify (run these after the migration) ----------
-- select policyname, cmd, qual, with_check from pg_policies
--  where schemaname='public' and tablename in ('store_members','stores','store_products')
--  order by tablename, policyname;
--
-- select m.email, s.name, s.slug, m.user_id
--   from public.store_members m join public.stores s on s.id = m.store_id;
