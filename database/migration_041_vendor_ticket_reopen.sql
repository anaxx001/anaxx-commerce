-- Vendor replies may reopen only their own store's tickets. Admins retain the
-- existing full-row policy; vendor sessions can change status/updated_at only.
revoke update on table public.vendor_support_tickets from authenticated;
grant update (status, priority, updated_at) on table public.vendor_support_tickets to authenticated;

create policy "vendor tickets member update"
on public.vendor_support_tickets
for update
to authenticated
using (is_store_member(store_id))
with check (is_store_member(store_id) and status = 'open');

create or replace function public.guard_vendor_support_ticket_vendor_update()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    if (to_jsonb(new) - array['status','updated_at'])
       is distinct from
       (to_jsonb(old) - array['status','updated_at']) then
      raise exception 'Vendors may only reopen a support ticket; other ticket changes require Anaxx.';
    end if;
    if new.status <> 'open' then
      raise exception 'A vendor reply can only reopen a ticket.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_vendor_support_ticket_vendor_update
on public.vendor_support_tickets;
create trigger guard_vendor_support_ticket_vendor_update
before update on public.vendor_support_tickets
for each row execute function public.guard_vendor_support_ticket_vendor_update();
