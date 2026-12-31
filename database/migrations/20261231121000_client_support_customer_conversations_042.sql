-- Customer-facing project support conversations.
-- Existing support messages are internal admin notes; keep them private.
alter table public.client_project_support_messages
  add column if not exists author_role text not null default 'admin'
    check (author_role in ('client','admin')),
  add column if not exists is_internal boolean not null default true;

create index if not exists client_project_support_messages_public_thread_idx
  on public.client_project_support_messages(ticket_id, created_at)
  where is_internal = false;

drop policy if exists "client project support admin only" on public.client_project_support_tickets;
drop policy if exists "client project support messages admin only" on public.client_project_support_messages;

create policy "client support admin full access"
on public.client_project_support_tickets
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "client support customer reads own tickets"
on public.client_project_support_tickets
for select to authenticated
using (
  lower(contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  and coalesce((select auth.jwt() ->> 'email'), '') <> ''
);

create policy "client support customer creates own ticket"
on public.client_project_support_tickets
for insert to authenticated
with check (
  lower(contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  and coalesce((select auth.jwt() ->> 'email'), '') <> ''
);

create policy "client support admin messages full access"
on public.client_project_support_messages
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "client support customer reads public messages"
on public.client_project_support_messages
for select to authenticated
using (
  is_internal = false
  and exists (
    select 1
    from public.client_project_support_tickets t
    where t.id = ticket_id
      and lower(t.contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
      and coalesce((select auth.jwt() ->> 'email'), '') <> ''
  )
);

create policy "client support customer sends public messages"
on public.client_project_support_messages
for insert to authenticated
with check (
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
);

create or replace function public.touch_client_support_ticket()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.client_project_support_tickets
     set updated_at = now()
   where id = new.ticket_id;
  return new;
end;
$$;

drop trigger if exists client_support_message_touches_ticket
  on public.client_project_support_messages;
create trigger client_support_message_touches_ticket
after insert on public.client_project_support_messages
for each row execute function public.touch_client_support_ticket();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'client_project_support_messages'
  ) then
    alter publication supabase_realtime
      add table public.client_project_support_messages;
  end if;
end $$;
