-- ANAXX Commerce migration 018: expose only the live-store plan marker.
-- The public runtime uses tier solely to select the published storefront template.
-- RLS on stores still limits anon to status='live'; no other private columns are granted.
grant select (tier) on public.stores to anon;
