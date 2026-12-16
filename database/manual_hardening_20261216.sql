-- Manual live-project hardening applied 2026-12-16.
-- Project: rartqeehwlaonuwibrzf
--
-- PostgreSQL 17 grants MAINTAIN, TRUNCATE, REFERENCES and TRIGGER as
-- separate table privileges. RLS does not protect TRUNCATE. The live
-- ACL audit found these unnecessary privileges on public tables for
-- anon and authenticated. Application access continues through the
-- existing SELECT/INSERT/UPDATE/DELETE grants and RLS policies.
--
-- This script records the change made to the live project. It is not
-- currently represented as a row in Supabase's migration ledger.

begin;

revoke truncate, references, trigger, maintain
  on all tables in schema public
  from anon, authenticated;

-- Future tables created by postgres in public should not inherit these
-- non-DML privileges for API roles.
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables
  from anon, authenticated;

commit;

-- Verification:
-- select c.relname,
--   has_table_privilege('anon', c.oid, 'TRUNCATE') as anon_truncate,
--   has_table_privilege('authenticated', c.oid, 'TRUNCATE') as auth_truncate,
--   has_table_privilege('anon', c.oid, 'MAINTAIN') as anon_maintain,
--   has_table_privilege('authenticated', c.oid, 'MAINTAIN') as auth_maintain
-- from pg_class c join pg_namespace n on n.oid=c.relnamespace
-- where n.nspname='public' and c.relkind='r'
-- order by c.relname;
--
-- Note: default privileges owned by supabase_admin could not be changed
-- with the connected SQL role (permission denied). Do not create app tables
-- as supabase_admin; use the normal postgres migration owner. If a table is
-- created by a different owner, inspect and revoke its grants explicitly.
