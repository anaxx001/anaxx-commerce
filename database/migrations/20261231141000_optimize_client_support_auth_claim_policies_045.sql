-- Evaluate JWT claims once per statement in support RLS policies.
drop policy if exists "client support ticket scoped read" on public.client_project_support_tickets;
drop policy if exists "client support ticket scoped insert" on public.client_project_support_tickets;
drop policy if exists "client support message scoped read" on public.client_project_support_messages;
drop policy if exists "client support message scoped insert" on public.client_project_support_messages;

create policy "client support ticket scoped read"
on public.client_project_support_tickets
for select to authenticated
using (
  public.is_admin()
  or (
    lower(contact_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
    and coalesce(((select auth.jwt()) ->> 'email'), '') <> ''
  )
);

create policy "client support ticket scoped insert"
on public.client_project_support_tickets
for insert to authenticated
with check (
  public.is_admin()
  or (
    lower(contact_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
    and coalesce(((select auth.jwt()) ->> 'email'), '') <> ''
  )
);

create policy "client support message scoped read"
on public.client_project_support_messages
for select to authenticated
using (
  public.is_admin()
  or (
    is_internal = false
    and exists (
      select 1
      from public.client_project_support_tickets t
      where t.id = ticket_id
        and lower(t.contact_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        and coalesce(((select auth.jwt()) ->> 'email'), '') <> ''
    )
  )
);

create policy "client support message scoped insert"
on public.client_project_support_messages
for insert to authenticated
with check (
  public.is_admin()
  or (
    author_id = (select auth.uid())
    and author_role = 'client'
    and is_internal = false
    and exists (
      select 1
      from public.client_project_support_tickets t
      where t.id = ticket_id
        and lower(t.contact_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        and coalesce(((select auth.jwt()) ->> 'email'), '') <> ''
    )
  )
);