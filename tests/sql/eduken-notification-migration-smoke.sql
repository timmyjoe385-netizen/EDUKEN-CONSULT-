-- Verify SQL-editor/import publishing, draft transitions, deduplication and service-role bypass.
do $$
declare
  v_user uuid := '11111111-1111-4111-8111-111111111111';
  v_opportunity uuid;
  v_admission uuid;
  v_update uuid;
  v_draft uuid;
  v_service_role uuid;
  v_count integer;
  v_default text;
begin
  perform set_config('request.jwt.claim.role', '', true);

  insert into public.opportunities (title, category, slug, is_published)
  values ('Test scholarship', 'Scholarship', 'test-scholarship', true)
  returning id into v_opportunity;

  insert into public.admissions (title, school, category, slug, is_published)
  values ('Test admission notice', 'Test University', 'Admission', 'test-admission', true)
  returning id into v_admission;

  insert into public.updates (title, category, slug, is_published)
  values ('Test jobs update', 'Jobs', 'test-jobs-update', true)
  returning id into v_update;

  select count(*) into v_count from public.notifications
  where user_id = v_user and source_key in (
    'opportunities:' || v_opportunity::text,
    'admissions:' || v_admission::text,
    'updates:' || v_update::text
  );
  if v_count <> 3 then raise exception 'Expected three private inbox alerts, found %', v_count; end if;

  if not exists (select 1 from public.notifications where user_id = v_user and source_key = 'opportunities:' || v_opportunity::text and category = 'scholarships' and url = '/opportunities/test-scholarship') then
    raise exception 'Opportunity alert category or destination is incorrect';
  end if;
  if not exists (select 1 from public.notifications where user_id = v_user and source_key = 'admissions:' || v_admission::text and category = 'admissions') then
    raise exception 'Admission alert was not created';
  end if;
  if not exists (select 1 from public.notifications where user_id = v_user and source_key = 'updates:' || v_update::text and category = 'jobs') then
    raise exception 'Update category normalization is incorrect';
  end if;

  insert into public.updates (title, category, is_published)
  values ('Draft that becomes published', 'Educational News', false)
  returning id into v_draft;
  if exists (select 1 from public.notifications where source_key = 'updates:' || v_draft::text) then
    raise exception 'Unpublished draft generated a notification';
  end if;
  update public.updates set is_published = true where id = v_draft;
  update public.updates set is_published = true where id = v_draft;
  select count(*) into v_count from public.notifications where source_key = 'updates:' || v_draft::text;
  if v_count <> 1 then raise exception 'Draft publication should create exactly one alert, found %', v_count; end if;

  perform set_config('request.jwt.claim.role', 'service_role', true);
  insert into public.updates (title, category, is_published)
  values ('Service role path uses Edge Function', 'Educational News', true)
  returning id into v_service_role;
  if exists (select 1 from public.notifications where source_key = 'updates:' || v_service_role::text) then
    raise exception 'Service-role write should be handled by the Edge Function, not the fallback trigger';
  end if;

  for v_default in
    select column_default from information_schema.columns
    where table_schema = 'public'
      and table_name in ('opportunities', 'admissions', 'updates')
      and column_name = 'notify_browser_push'
  loop
    if v_default not like '%true%' then raise exception 'New content browser push default must be true'; end if;
  end loop;
end $$;
