-- Cover the remaining catalogue workflow foreign keys with indexes.
-- The main store/status and access/submission query indexes are defined in the original migration.
create index if not exists client_catalogue_access_intake_idx
  on public.client_catalogue_access(intake_id);
create index if not exists client_catalogue_access_created_by_idx
  on public.client_catalogue_access(created_by);
create index if not exists client_catalogue_submissions_imported_product_idx
  on public.client_catalogue_submissions(imported_product_id);
create index if not exists client_catalogue_submissions_reviewed_by_idx
  on public.client_catalogue_submissions(reviewed_by);
create index if not exists client_catalogue_uploads_store_idx
  on public.client_catalogue_uploads(store_id);
