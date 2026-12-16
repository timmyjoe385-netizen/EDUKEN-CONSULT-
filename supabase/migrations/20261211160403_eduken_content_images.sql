-- Public, read-only images attached to EDUKEN editorial posts.
-- Upload URLs are issued only by the admin-authenticated Edge Function.
alter table public.opportunities add column if not exists image_url text;
alter table public.admissions add column if not exists image_url text;
alter table public.updates add column if not exists image_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'eduken-content-images',
  'eduken-content-images',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public visitors can read published post imagery through the bucket's public URL.
-- No anon/authenticated INSERT, UPDATE or DELETE policy is created. The Edge Function
-- uses the service-role client to issue short-lived signed upload URLs to verified admins.
