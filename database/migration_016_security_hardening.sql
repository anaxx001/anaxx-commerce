-- ANAXX Commerce migration 016: security hardening
-- Tightens a legacy public view, narrows helper execution grants, and caps media uploads.
-- No application rows or stored objects are deleted.

-- The view exposes only public presentation columns for live stores.
-- Run with the caller's privileges so the underlying stores RLS applies.
alter view public.stores_public set (security_invoker = true);

-- The vendor media policies run as authenticated users only.
-- The helper is not intended as a public RPC endpoint.
revoke all on function public.is_store_slug_member(text) from public;
grant execute on function public.is_store_slug_member(text) to authenticated, service_role;

-- Trigger functions are invoked by their attached trigger, not by client RPC.
revoke all on function public.check_enquiry_rate() from public;

-- The existing UI accepts JPEG, PNG, WebP, GIF and SVG uploads.
-- Match the documented 5 MB logo guidance and preserve the public media bucket.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/svg+xml'
    ]
where id = 'media';
