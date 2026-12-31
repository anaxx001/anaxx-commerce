-- Keep ticket activity timestamps current without granting customers ticket UPDATE access.
create or replace function public.touch_client_support_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin()
     and not exists (
       select 1
       from public.client_project_support_tickets t
       where t.id = new.ticket_id
         and lower(t.contact_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
         and coalesce((select auth.jwt() ->> 'email'), '') <> ''
     ) then
    raise exception 'Not authorised to update this support conversation';
  end if;

  update public.client_project_support_tickets
     set updated_at = now()
   where id = new.ticket_id;
  return new;
end;
$$;
revoke all on function public.touch_client_support_ticket() from public, anon, authenticated;