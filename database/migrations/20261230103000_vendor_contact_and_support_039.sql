-- Private vendor contact profiles and support ticket foundation.
create table if not exists public.vendor_contact_profiles (
  store_id uuid primary key references public.stores(id) on delete cascade,
  full_name text not null default '',
  contact_email text not null default '',
  whatsapp_number text not null default '',
  alternate_phone text not null default '',
  preferred_contact_method text not null default 'whatsapp'
    check (preferred_contact_method in ('whatsapp','email','phone')),
  country text not null default '',
  city text not null default '',
  updated_at timestamptz not null default now(),
  constraint vendor_contact_name_length check (char_length(full_name) <= 160),
  constraint vendor_contact_email_length check (char_length(contact_email) <= 254),
  constraint vendor_contact_whatsapp_length check (char_length(whatsapp_number) <= 40),
  constraint vendor_contact_alt_length check (char_length(alternate_phone) <= 40)
);
alter table public.vendor_contact_profiles enable row level security;
grant select, insert, update on public.vendor_contact_profiles to authenticated;
drop policy if exists "vendor contact admin all" on public.vendor_contact_profiles;
create policy "vendor contact admin all" on public.vendor_contact_profiles
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "vendor contact member read" on public.vendor_contact_profiles;
create policy "vendor contact member read" on public.vendor_contact_profiles
for select to authenticated using (public.is_store_member(store_id));
drop policy if exists "vendor contact member insert" on public.vendor_contact_profiles;
create policy "vendor contact member insert" on public.vendor_contact_profiles
for insert to authenticated with check (public.is_store_member(store_id));
drop policy if exists "vendor contact member update" on public.vendor_contact_profiles;
create policy "vendor contact member update" on public.vendor_contact_profiles
for update to authenticated using (public.is_store_member(store_id))
with check (public.is_store_member(store_id));

create table if not exists public.vendor_support_tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('AC-V-' || to_char(now() at time zone 'utc','YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
  store_id uuid not null references public.stores(id) on delete cascade,
  submitted_by uuid not null references auth.users(id),
  category text not null check (category in ('complaint','technical','assistance','suggestion','question')),
  subject text not null check (char_length(subject) between 4 and 180),
  description text not null check (char_length(description) between 10 and 8000),
  attachment_urls text[] not null default '{}',
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_vendor','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vendor_support_tickets_store_updated_idx on public.vendor_support_tickets(store_id,updated_at desc);
create index if not exists vendor_support_tickets_status_updated_idx on public.vendor_support_tickets(status,updated_at desc);
alter table public.vendor_support_tickets enable row level security;
grant select, insert, update on public.vendor_support_tickets to authenticated;
drop policy if exists "vendor tickets admin all" on public.vendor_support_tickets;
create policy "vendor tickets admin all" on public.vendor_support_tickets
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "vendor tickets member read" on public.vendor_support_tickets;
create policy "vendor tickets member read" on public.vendor_support_tickets
for select to authenticated using (public.is_store_member(store_id));
drop policy if exists "vendor tickets member insert" on public.vendor_support_tickets;
create policy "vendor tickets member insert" on public.vendor_support_tickets
for insert to authenticated with check (public.is_store_member(store_id) and submitted_by = (select auth.uid()));

create table if not exists public.vendor_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.vendor_support_tickets(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  author_role text not null check (author_role in ('vendor','admin')),
  message text not null check (char_length(message) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index if not exists vendor_support_messages_ticket_created_idx on public.vendor_support_messages(ticket_id,created_at);
alter table public.vendor_support_messages enable row level security;
grant select, insert on public.vendor_support_messages to authenticated;
drop policy if exists "vendor support messages admin all" on public.vendor_support_messages;
create policy "vendor support messages admin all" on public.vendor_support_messages
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "vendor support messages member read" on public.vendor_support_messages;
create policy "vendor support messages member read" on public.vendor_support_messages
for select to authenticated using (exists (
  select 1 from public.vendor_support_tickets t
  where t.id = ticket_id and public.is_store_member(t.store_id)
));
drop policy if exists "vendor support messages member insert" on public.vendor_support_messages;
create policy "vendor support messages member insert" on public.vendor_support_messages
for insert to authenticated with check (
  author_role = 'vendor' and author_id = (select auth.uid()) and exists (
    select 1 from public.vendor_support_tickets t
    where t.id = ticket_id and public.is_store_member(t.store_id)
  )
);
