-- Keep the prescribed UTME reading text private. The API mints short-lived
-- signed URLs only after verifying a Google-authenticated EDUKEN student.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'student-library',
  'student-library',
  false,
  20971520,
  array['application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- No authenticated/public SELECT policy is added. Downloads are mediated by
-- the server-side, Google-authenticated signed-URL endpoint.
