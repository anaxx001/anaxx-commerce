-- Keep each support-table action on one policy so admin/customer access does not stack permissive policies.
drop policy if exists "client support admin full access" on public.client_project_support_tickets;
drop policy if exists "client support customer reads own tickets" on public.client_project_support_tickets;
drop policy if exists "client support customer creates own ticket" on public.client_project_support_tickets;
drop policy if exists "client support admin messages full access" on public.client_project_support_messages;
drop policy if exists "client support customer reads public messages" on public.client_project_support_messages;
drop policy if exists "client support customer sends public messages" on public.client_project_support_messages;

create policy "client support ticket scoped read"
on public.client_project_support_tickets
for select to authenticated
using (
  public.is_admin()
  or (
    lower(contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    and coalesce((select auth.jwt() ->> 'email'), '') <> ''
  )
);

create policy "client support ticket scoped insert"
on public.client_project_support_tickets
for insert to authenticated
with check (
  public.is_admin()
  or (
    lower(contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    and coalesce((select auth.jwt() ->> 'email'), '') <> ''
  )
);

create policy "client support ticket admin update"
on public.client_project_support_tickets
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "client support ticket admin delete"
on public.client_project_support_tickets
for delete to authenticated
using (public.is_admin());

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
        and lower(t.contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
        and coalesce((select auth.jwt() ->> 'email'), '') <> ''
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
        and lower(t.contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
        and coalesce((select auth.jwt() ->> 'email'), '') <> ''
    )
  )
);

create policy "client support message admin update"
on public.client_project_support_messages
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "client support message admin delete"
on public.client_project_support_messages
for delete to authenticated
using (public.is_admin());

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'client_project_support_tickets'
  ) then
    alter publication supabase_realtime
      add table public.client_project_support_tickets;
  end if;
end $$;