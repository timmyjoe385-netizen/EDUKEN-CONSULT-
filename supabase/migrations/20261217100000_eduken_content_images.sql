-- Public read-only editorial images. Admin uploads are issued only through signed URLs.
alter table public.opportunities add column if not exists image_url text;
alter table public.admissions add column if not exists image_url text;
alter table public.updates add column if not exists image_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eduken-content-images', 'eduken-content-images', true, 8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
-- Intentionally no client INSERT/UPDATE/DELETE storage policies. The API uses service role
-- to issue time-limited upload URLs after requireAdmin().
