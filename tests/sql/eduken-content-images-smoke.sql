do $$
declare v_bucket record; v_count integer;
begin
  foreach v_count in array array[1,2,3] loop null; end loop;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='opportunities' and column_name='image_url' and data_type='text') then raise exception 'opportunities.image_url missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='admissions' and column_name='image_url' and data_type='text') then raise exception 'admissions.image_url missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='updates' and column_name='image_url' and data_type='text') then raise exception 'updates.image_url missing'; end if;
  select public,file_size_limit,allowed_mime_types into v_bucket from storage.buckets where id='eduken-content-images';
  if not found or v_bucket.public is not true or v_bucket.file_size_limit <> 8388608 then raise exception 'EDUKEN image bucket configuration incorrect'; end if;
  if not (v_bucket.allowed_mime_types @> array['image/jpeg','image/png','image/webp','image/gif']::text[]) then raise exception 'EDUKEN image MIME allow-list incomplete'; end if;
  select count(*) into v_count from pg_policies where schemaname='storage' and tablename='objects' and policyname ilike '%eduken%content%image%';
  if v_count <> 0 then raise exception 'Client storage object policies must not be created'; end if;
end $$;
