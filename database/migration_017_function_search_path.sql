-- ANAXX Commerce migration 017: pin search_path on trigger/helper functions.
-- All referenced application objects are already schema-qualified; this prevents
-- name-shadowing if the database role's search_path changes.
alter function public.check_enquiry_rate() set search_path = public, pg_temp;
alter function public.enforce_product_cap() set search_path = public, pg_temp;
alter function public.enforce_tier_downgrade() set search_path = public, pg_temp;
alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.tier_product_cap(text) set search_path = public, pg_temp;
