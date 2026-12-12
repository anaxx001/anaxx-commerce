-- ANAXX COMMERCE — migration_009_store_delete_policy.sql
--
-- STATUS: NOT APPLIED. This file is a proposal only. It has never been run
-- against the live project (rartqeehwlaonuwibrzf) and it must not be run
-- without the owner's explicit approval.
--
-- WHY IT EXISTS
-- The admin's Delete store action (added in admin.js) performs a write to the
-- store row before it deletes anything. If that write is refused, the action
-- stops with "the admin delete policy is missing" and this is the SQL that
-- would fix it.
--
-- WHAT THE LIVE DATABASE ALREADY HAS (verified 2026-12-12)
--   public.stores          policy "stores admin all"          for all using (public.is_admin()) with check (public.is_admin())
--   public.store_products  policy "store products admin all"  for all using (public.is_admin()) with check (public.is_admin())
--   public.store_members   policy "store members admin all"   for all using (public.is_admin()) with check (public.is_admin())
-- plus
--   grant insert, update, delete on public.stores         to authenticated;  (migration_006, line 148)
--   grant insert, update, delete on public.store_products to authenticated;  (migration_006, line 149)
--   grant insert, update, delete on public.store_members  to authenticated;  (migration_007, line 160)
--
-- A "for all" policy covers SELECT, INSERT, UPDATE and DELETE, and for DELETE
-- only the USING clause is evaluated. So an authenticated admin (a row in
-- admin_users, is_admin() true) can already delete from all three tables.
-- Nothing in this file is needed for the feature to work today.
--
-- WHEN TO RUN IT
-- Only if pg_policies on the live project no longer shows the three admin-all
-- policies above (drift, a manual revoke, a restore from an older backup).
-- Run the check first; do not run the DDL blind.
--
--   select schemaname, tablename, policyname, cmd, qual, with_check
--     from pg_policies
--    where schemaname = 'public'
--      and tablename in ('stores','store_products','store_members')
--    order by tablename, policyname;
--
-- The statements below are idempotent, they only recreate a permissive policy
-- for admins, and they never touch the member or public policies. They do not
-- widen access to anyone who is not already in admin_users.

-- ---- stores -------------------------------------------------------------
drop policy if exists "stores admin delete" on public.stores;
create policy "stores admin delete" on public.stores
  for delete
  using (public.is_admin());

-- ---- store_products -----------------------------------------------------
drop policy if exists "store products admin delete" on public.store_products;
create policy "store products admin delete" on public.store_products
  for delete
  using (public.is_admin());

-- ---- store_members ------------------------------------------------------
drop policy if exists "store members admin delete" on public.store_members;
create policy "store members admin delete" on public.store_members
  for delete
  using (public.is_admin());

-- ---- table privileges (no-ops if the grants above are already in place) --
grant delete on public.stores          to authenticated;
grant delete on public.store_products  to authenticated;
grant delete on public.store_members   to authenticated;

-- Verify (expect three rows, all with cmd = 'DELETE'):
--   select tablename, policyname, cmd from pg_policies
--    where schemaname='public' and cmd='DELETE'
--      and tablename in ('stores','store_products','store_members');
