-- Console notifications, vendor announcements and store activity trail.
create table if not exists public.console_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid references public.stores(id) on delete cascade,
  audience text not null check (audience in ('admin','vendor')),
  event_type text not null,
  title text not null,
  body text not null default '',
  entity_type text not null default '',
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists console_notifications_recipient_unread_idx on public.console_notifications(recipient_user_id,read_at,created_at desc);
alter table public.console_notifications enable row level security;
grant select,update on public.console_notifications to authenticated;
drop policy if exists "console notifications recipient read" on public.console_notifications;
create policy "console notifications recipient read" on public.console_notifications
for select to authenticated using (recipient_user_id=(select auth.uid()) or public.is_admin());
drop policy if exists "console notifications recipient update" on public.console_notifications;
create policy "console notifications recipient update" on public.console_notifications
for update to authenticated using (recipient_user_id=(select auth.uid()) or public.is_admin())
with check (recipient_user_id=(select auth.uid()) or public.is_admin());

create table if not exists public.vendor_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 180),
  body text not null check (char_length(body) between 5 and 8000),
  target_store_id uuid references public.stores(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists vendor_announcements_published_idx on public.vendor_announcements(status,published_at desc);
alter table public.vendor_announcements enable row level security;
grant select,insert,update,delete on public.vendor_announcements to authenticated;
drop policy if exists "vendor announcements admin all" on public.vendor_announcements;
create policy "vendor announcements admin all" on public.vendor_announcements
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "vendor announcements member read" on public.vendor_announcements;
create policy "vendor announcements member read" on public.vendor_announcements
for select to authenticated using (
  status='published' and (
    target_store_id is null or public.is_store_member(target_store_id)
  )
);

create table if not exists public.store_activity_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  actor_id uuid references auth.users(id),
  actor_role text not null check (actor_role in ('admin','vendor','system')),
  event_type text not null,
  summary text not null,
  entity_type text not null default '',
  entity_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists store_activity_events_store_created_idx on public.store_activity_events(store_id,created_at desc);
alter table public.store_activity_events enable row level security;
grant select on public.store_activity_events to authenticated;
drop policy if exists "store activity admin read" on public.store_activity_events;
create policy "store activity admin read" on public.store_activity_events
for select to authenticated using (public.is_admin());
drop policy if exists "store activity member read" on public.store_activity_events;
create policy "store activity member read" on public.store_activity_events
for select to authenticated using (public.is_store_member(store_id));

create or replace function public.notify_admins_vendor_ticket()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare sname text;
begin
  select name into sname from public.stores where id=new.store_id;
  insert into public.store_activity_events(store_id,actor_id,actor_role,event_type,summary,entity_type,entity_id)
  values(new.store_id,new.submitted_by,'vendor','support_ticket_created','Vendor submitted a support request: '||new.reference,'vendor_support_ticket',new.id);
  insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
  select a.user_id,new.store_id,'admin','vendor_support_ticket','New vendor support request · '||new.reference,
    coalesce(sname,'Vendor store')||' · '||new.subject,'vendor_support_ticket',new.id
  from public.admin_users a;
  return new;
end $$;
revoke all on function public.notify_admins_vendor_ticket() from public,anon,authenticated;
drop trigger if exists trg_notify_admins_vendor_ticket on public.vendor_support_tickets;
create trigger trg_notify_admins_vendor_ticket after insert on public.vendor_support_tickets
for each row execute function public.notify_admins_vendor_ticket();

create or replace function public.notify_vendor_support_message()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare t public.vendor_support_tickets%rowtype;
begin
  select * into t from public.vendor_support_tickets where id=new.ticket_id;
  if not found then return new; end if;
  insert into public.store_activity_events(store_id,actor_id,actor_role,event_type,summary,entity_type,entity_id)
  values(t.store_id,new.author_id,new.author_role,'support_message',case when new.author_role='admin' then 'Anaxx replied to support request ' else 'Vendor replied to support request ' end||t.reference,'vendor_support_ticket',t.id);
  if new.author_role='vendor' then
    insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
    select a.user_id,t.store_id,'admin','vendor_support_reply','Vendor replied · '||t.reference,t.subject,'vendor_support_ticket',t.id
    from public.admin_users a;
  else
    insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
    select distinct m.user_id,t.store_id,'vendor','admin_support_reply','Anaxx replied · '||t.reference,t.subject,'vendor_support_ticket',t.id
    from public.store_members m where m.store_id=t.store_id and m.user_id is not null;
  end if;
  update public.vendor_support_tickets set updated_at=now() where id=t.id;
  return new;
end $$;
revoke all on function public.notify_vendor_support_message() from public,anon,authenticated;
drop trigger if exists trg_notify_vendor_support_message on public.vendor_support_messages;
create trigger trg_notify_vendor_support_message after insert on public.vendor_support_messages
for each row execute function public.notify_vendor_support_message();

create or replace function public.notify_vendor_support_status_change()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if old.status is distinct from new.status or old.priority is distinct from new.priority then
    if public.is_admin() then
      insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
      select distinct m.user_id,new.store_id,'vendor','support_status','Support request updated · '||new.reference,
        'Status: '||replace(new.status,'_',' ')||' · Priority: '||new.priority,'vendor_support_ticket',new.id
      from public.store_members m where m.store_id=new.store_id and m.user_id is not null;
      insert into public.store_activity_events(store_id,actor_id,actor_role,event_type,summary,entity_type,entity_id)
      values(new.store_id,auth.uid(),'admin','support_status_changed','Anaxx updated support request '||new.reference,'vendor_support_ticket',new.id);
    else
      insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
      select a.user_id,new.store_id,'admin','support_status','Vendor updated support request · '||new.reference,
        'Status: '||replace(new.status,'_',' ')||' · Priority: '||new.priority,'vendor_support_ticket',new.id
      from public.admin_users a;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.notify_vendor_support_status_change() from public,anon,authenticated;
drop trigger if exists trg_notify_vendor_support_status_change on public.vendor_support_tickets;
create trigger trg_notify_vendor_support_status_change after update on public.vendor_support_tickets
for each row execute function public.notify_vendor_support_status_change();

create or replace function public.log_vendor_contact_profile_change()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.store_activity_events(store_id,actor_id,actor_role,event_type,summary,entity_type,entity_id)
  values(new.store_id,auth.uid(),'vendor','contact_profile_updated','Vendor updated private contact details.','vendor_contact_profile',new.store_id);
  insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
  select a.user_id,new.store_id,'admin','vendor_contact_updated','Vendor contact profile updated',
    'Private contact details were updated for store '||s.name||'.','vendor_contact_profile',new.store_id
  from public.admin_users a cross join public.stores s where s.id=new.store_id;
  return new;
end $$;
revoke all on function public.log_vendor_contact_profile_change() from public,anon,authenticated;
drop trigger if exists trg_log_vendor_contact_profile_change on public.vendor_contact_profiles;
create trigger trg_log_vendor_contact_profile_change after insert or update on public.vendor_contact_profiles
for each row execute function public.log_vendor_contact_profile_change();

create or replace function public.notify_vendor_announcement()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.status='published' and (tg_op='INSERT' or old.status is distinct from 'published' or old.title is distinct from new.title or old.body is distinct from new.body) then
    if new.target_store_id is null then
      insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
      select distinct m.user_id,m.store_id,'vendor','announcement','New Anaxx announcement · '||new.title,new.body,'vendor_announcement',new.id
      from public.store_members m where m.user_id is not null;
    else
      insert into public.console_notifications(recipient_user_id,store_id,audience,event_type,title,body,entity_type,entity_id)
      select distinct m.user_id,new.target_store_id,'vendor','announcement','Anaxx announcement · '||new.title,new.body,'vendor_announcement',new.id
      from public.store_members m where m.store_id=new.target_store_id and m.user_id is not null;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.notify_vendor_announcement() from public,anon,authenticated;
drop trigger if exists trg_notify_vendor_announcement on public.vendor_announcements;
create trigger trg_notify_vendor_announcement after insert or update on public.vendor_announcements
for each row execute function public.notify_vendor_announcement();
