-- Allow ICO favicons in the public media bucket (the admin uploads PNG, SVG or ICO).
-- Additive and safe to re-run; existing objects and the 5 MB limit are untouched.
update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct t)
  from unnest(allowed_mime_types || array['image/x-icon', 'image/vnd.microsoft.icon']) as t
)
where id = 'media' and allowed_mime_types is not null;
