-- ============================================================================
-- ANAXX COMMERCE — migration_004_hardening.sql
-- ============================================================================
-- WHAT THIS FILE DOES, IN PLAIN ENGLISH
--
-- 1. Locks down public.is_admin()
--    is_admin() is the helper function every admin policy calls to ask "is the
--    person making this request on the admin allow-list?". It runs as the
--    function owner (security definer), which means it looks things up with
--    the owner's rights, not the caller's.
--    Problem: it had NO fixed search_path. If someone could create a table or
--    function named like the ones it uses in a schema that comes first on the
--    search path, they could shadow the real thing and make is_admin() answer
--    "yes" to the wrong person. This migration recreates the function with
--    `set search_path = public, pg_temp` so it always looks in public first
--    and never in a schema an attacker controls.
--
--    About revoking EXECUTE:
--    The brief suggested revoking execute from anon/authenticated. I checked
--    the existing policies in database/policies.sql before doing that, and it
--    would break the site:
--      - Every admin write policy (lines 29-119: services, portfolio,
--        pricing, faqs, testimonials, social_links, sections, nav_items,
--        site_settings, enquiries, admin_users) is `using (public.is_admin())
--        with check (public.is_admin())`. Those run as `authenticated`. Revoke
--        execute from authenticated and the admin panel starts failing with
--        "permission denied for function is_admin" on every save.
--      - `admin self read` (policies.sql line 114) is
--        `for select using (user_id = auth.uid() or public.is_admin())`.
--        Postgres evaluates both sides of that OR, so anyone reading the
--        table (including anonymous visitors) needs execute on is_admin().
--        Revoke it from anon and that policy errors out for public visitors.
--    So: NO revoke from anon or authenticated. What this migration does
--    instead is remove the implicit grant to the PUBLIC pseudo-role (which
--    Postgres gives every function by default) and grant execute explicitly to
--    exactly the two roles that need it. Same behaviour, narrower surface, and
--    it cannot silently widen if a new role is added later.
--
-- 2. Tightens the anonymous "insert an enquiry" policy on public.enquiries
--    Before: `for insert with check (true)` — anyone with the public anon key
--    could insert a row with any status they liked, including
--    status = 'resolved'. A row saved as 'resolved' never appears in the
--    admin's "new enquiries" list, so a real customer's message could vanish.
--    Now the insert is only accepted when:
--      - status = 'new'                       (the site never gets to choose)
--      - 2 <= length(name) <= 120             (no blank or essay-long names)
--      - 10 <= length(message) <= 3000        (no "hi" spam, no huge payloads)
--    Note the form also sends email/phone; those are unchanged here.
--
-- 3. Re-asserts the enquiry length CHECK constraints idempotently
--    migration_003 added chk_enquiry_name_len and chk_enquiry_message_len with
--    a plain `alter table ... add constraint`, which errors the second time it
--    is run. This file drops-if-exists then adds, so the whole migration can
--    be run as many times as you like. Migration 003 itself is untouched.
--
-- SAFE TO RUN TWICE: every statement is either `create or replace`,
-- `drop ... if exists` followed by a create, or `drop policy if exists`
-- followed by a create. Nothing here deletes data. Nothing here drops a table.
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query -> paste this whole
-- file -> Run. Then reload the site.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. is_admin(): same logic, fixed search_path, explicit grants
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid()
  );
$$;

-- Take away the implicit PUBLIC grant every function gets by default...
revoke all on function public.is_admin() from public;

-- ...and give execute back to exactly the roles the policies need.
-- Do NOT remove these two grants: the admin write policies run as
-- `authenticated`, and the admin_users select policy needs is_admin() for
-- anonymous visitors too. See the header comment.
grant execute on function public.is_admin() to anon, authenticated;

comment on function public.is_admin() is
  'True when the current auth user is on the admin allow-list. SECURITY DEFINER with a fixed search_path (public, pg_temp) so it cannot be shadowed.';


-- ----------------------------------------------------------------------------
-- 2. Enquiries: force status = 'new' and sane lengths on anonymous insert
-- ----------------------------------------------------------------------------
drop policy if exists "enquiries anon insert" on public.enquiries;

create policy "enquiries anon insert"
  on public.enquiries
  for insert
  to anon, authenticated
  with check (
    status = 'new'
    and char_length(name) between 2 and 120
    and char_length(coalesce(message, '')) between 10 and 3000
  );


-- ----------------------------------------------------------------------------
-- 3. Enquiry length CHECK constraints, re-runnable this time
-- ----------------------------------------------------------------------------
alter table public.enquiries drop constraint if exists chk_enquiry_name_len;
alter table public.enquiries
  add constraint chk_enquiry_name_len
  check (char_length(name) between 2 and 120);

alter table public.enquiries drop constraint if exists chk_enquiry_message_len;
alter table public.enquiries
  add constraint chk_enquiry_message_len
  check (char_length(coalesce(message, '')) between 10 and 3000);


-- ----------------------------------------------------------------------------
-- Done. Verify with:
--   select proname, proconfig from pg_proc where proname = 'is_admin';
--     -- proconfig should show {search_path=public, pg_temp}
--   select policyname, with_check from pg_policies
--    where tablename = 'enquiries' and cmd = 'INSERT';
--     -- with_check should mention status = 'new'
-- ----------------------------------------------------------------------------
