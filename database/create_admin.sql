-- ============================================================================
-- ANAXX COMMERCE — create_admin.sql
-- ============================================================================
-- Run this AFTER you have created your login in Supabase:
--   Dashboard -> Authentication -> Users -> Add user
--   (your email + a password, tick "Auto Confirm User")
--
-- Then replace the email below with that exact email and run this file in the
-- SQL Editor. It copies the new auth user into public.admin_users, which is the
-- allow-list every admin policy checks. No row here = no admin access, even
-- with a correct password.
--
-- Safe to run more than once. Safe to run for a second admin: change the email.
-- ============================================================================

insert into public.admin_users (user_id, email)
select id, email
from auth.users
where lower(email) = lower('you@example.com')   -- <-- put YOUR admin email here
on conflict (user_id) do update set email = excluded.email;

-- Check it worked (should return one row):
select user_id, email, created_at from public.admin_users;
