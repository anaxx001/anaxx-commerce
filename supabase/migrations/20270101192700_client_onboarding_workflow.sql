-- Approved client onboarding handoff. The intake remains the source of truth;
-- this adds workflow metadata and a nullable link to the manually-created store.
alter table public.client_intakes drop constraint if exists client_intakes_status_check;
alter table public.client_intakes add constraint client_intakes_status_check check (status in ('new','contacted','quoted','approved','won','lost'));
alter table public.client_intakes add column if not exists onboarding_status text not null default 'not_started', add column if not exists approved_at timestamptz, add column if not exists onboarding_notes text, add column if not exists store_id uuid references public.stores(id) on delete set null;
alter table public.client_intakes drop constraint if exists client_intakes_onboarding_status_check;
alter table public.client_intakes add constraint client_intakes_onboarding_status_check check (onboarding_status in ('not_started','awaiting_setup','in_progress','awaiting_client','ready_for_review','live'));
create index if not exists client_intakes_onboarding_status_idx on public.client_intakes (onboarding_status, created_at desc);
update public.client_intakes set status='approved', onboarding_status='awaiting_setup', approved_at=coalesce(approved_at,now()) where status='new' and id='6cc026b0-fc12-4fee-8b08-9b846f9d5181';
