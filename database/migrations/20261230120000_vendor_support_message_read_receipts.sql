-- Cross-device vendor read receipts for Anaxx-authored support replies.
create table if not exists public.vendor_support_message_reads (
  message_id uuid not null references public.vendor_support_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists vendor_support_message_reads_user_idx
  on public.vendor_support_message_reads (user_id, read_at desc);

alter table public.vendor_support_message_reads enable row level security;
revoke all on table public.vendor_support_message_reads from anon, authenticated;
grant select, insert on table public.vendor_support_message_reads to authenticated;

drop policy if exists "vendors read own support message receipts" on public.vendor_support_message_reads;
create policy "vendors read own support message receipts"
on public.vendor_support_message_reads
for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.vendor_support_messages m
    join public.vendor_support_tickets t on t.id = m.ticket_id
    where m.id = vendor_support_message_reads.message_id
      and m.author_role = 'admin'
      and public.is_store_member(t.store_id)
  )
);

drop policy if exists "vendors mark own admin replies read" on public.vendor_support_message_reads;
create policy "vendors mark own admin replies read"
on public.vendor_support_message_reads
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.vendor_support_messages m
    join public.vendor_support_tickets t on t.id = m.ticket_id
    where m.id = vendor_support_message_reads.message_id
      and m.author_role = 'admin'
      and public.is_store_member(t.store_id)
  )
);
