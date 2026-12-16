-- Verify editorial image columns and the public read-only image bucket.
do $$
declare
  v_table text;
  v_count integer;
  v_bucket record;
begin
  foreach v_table in array array['opportunities', 'admissions', 'updates'] loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = v_table and column_name = 'image_url' and data_type = 'text'
    ) then
      raise exception 'image_url text column missing from public.%', v_table;
    end if;
  end loop;

  select public, file_size_limit, allowed_mime_types
    into v_bucket
  from storage.buckets where id = 'eduken-content-images';
  if not found then raise exception 'EDUKEN content image bucket is missing'; end if;
  if v_bucket.public is not true then raise exception 'EDUKEN content image bucket must be public for public post display'; end if;
  if v_bucket.file_size_limit <> 8388608 then raise exception 'EDUKEN content image bucket must enforce an 8 MB limit'; end if;
  if not (v_bucket.allowed_mime_types @> array['image/jpeg','image/png','image/webp','image/gif']::text[]) then
    raise exception 'EDUKEN content image bucket MIME allow-list is incomplete';
  end if;

  select count(*) into v_count
  from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and policyname ilike '%eduken%content%image%';
  if v_count <> 0 then raise exception 'No client-side storage object policies should be added; signed uploads are issued by the admin API'; end if;
end $$;
