-- Separate client-project support register and private vendor ticket attachments.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('vendor-support','vendor-support',false,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "vendor support files admin all" on storage.objects;
create policy "vendor support files admin all" on storage.objects
for all to authenticated using (bucket_id='vendor-support' and public.is_admin())
with check (bucket_id='vendor-support' and public.is_admin());
drop policy if exists "vendor support files member read" on storage.objects;
create policy "vendor support files member read" on storage.objects
for select to authenticated using (
  bucket_id='vendor-support' and exists (
    select 1 from public.store_members sm
    where sm.store_id::text = (storage.foldername(name))[1]
      and sm.user_id = (select auth.uid())
  )
);
drop policy if exists "vendor support files member insert" on storage.objects;
create policy "vendor support files member insert" on storage.objects
for insert to authenticated with check (
  bucket_id='vendor-support' and exists (
    select 1 from public.store_members sm
    where sm.store_id::text = (storage.foldername(name))[1]
      and sm.user_id = (select auth.uid())
  )
);

create table if not exists public.client_project_support_tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('AC-C-' || to_char(now() at time zone 'utc','YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
  client_name text not null check (char_length(client_name) between 2 and 160),
  business_name text not null default '',
  contact_email text not null default '',
  whatsapp_number text not null default '',
  project_reference text not null default '',
  category text not null default 'question' check (category in ('complaint','technical','assistance','change_request','question','billing')),
  subject text not null check (char_length(subject) between 4 and 180),
  description text not null check (char_length(description) between 10 and 8000),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_client','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_project_support_updated_idx on public.client_project_support_tickets(status,updated_at desc);
alter table public.client_project_support_tickets enable row level security;
grant select,insert,update,delete on public.client_project_support_tickets to authenticated;
drop policy if exists "client project support admin only" on public.client_project_support_tickets;
create policy "client project support admin only" on public.client_project_support_tickets
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.client_project_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.client_project_support_tickets(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  message text not null check (char_length(message) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index if not exists client_project_support_messages_ticket_created_idx on public.client_project_support_messages(ticket_id,created_at);
alter table public.client_project_support_messages enable row level security;
grant select,insert,update,delete on public.client_project_support_messages to authenticated;
drop policy if exists "client project support messages admin only" on public.client_project_support_messages;
create policy "client project support messages admin only" on public.client_project_support_messages
for all to authenticated using (public.is_admin()) with check (public.is_admin());
