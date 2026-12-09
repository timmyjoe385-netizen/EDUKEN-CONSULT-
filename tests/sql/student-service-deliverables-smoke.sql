-- Integration checks for private student service deliverables.
-- Runs only in the disposable PostgreSQL service used by GitHub Actions.
do $test$
declare
  v_bucket storage.buckets%rowtype;
  v_policy_expression text;
begin
  if to_regclass('public.service_deliverables') is null then
    raise exception 'STUDENT_DELIVERABLES_TABLE_MISSING';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.service_deliverables'::regclass) then
    raise exception 'STUDENT_DELIVERABLES_RLS_DISABLED';
  end if;

  select qual into v_policy_expression
  from pg_policies
  where schemaname = 'public'
    and tablename = 'service_deliverables'
    and policyname = 'Students can view their published service deliverables'
    and cmd = 'SELECT'
    and roles @> array['authenticated']::name[];
  if v_policy_expression is null
     or position('user_id' in v_policy_expression) = 0
     or position('auth.uid' in v_policy_expression) = 0
     or position('published_at' in v_policy_expression) = 0 then
    raise exception 'STUDENT_DELIVERABLES_OWNERSHIP_POLICY_MISSING_OR_WEAK: %', v_policy_expression;
  end if;

  if has_table_privilege('anon', 'public.service_deliverables', 'SELECT')
     or not has_table_privilege('authenticated', 'public.service_deliverables', 'SELECT')
     or has_table_privilege('authenticated', 'public.service_deliverables', 'INSERT')
     or has_table_privilege('authenticated', 'public.service_deliverables', 'UPDATE')
     or has_table_privilege('authenticated', 'public.service_deliverables', 'DELETE')
     or not has_table_privilege('service_role', 'public.service_deliverables', 'SELECT')
     or not has_table_privilege('service_role', 'public.service_deliverables', 'INSERT')
     or not has_table_privilege('service_role', 'public.service_deliverables', 'UPDATE')
     or not has_table_privilege('service_role', 'public.service_deliverables', 'DELETE') then
    raise exception 'STUDENT_DELIVERABLES_TABLE_GRANTS_UNSAFE';
  end if;

  if to_regclass('public.service_deliverables_student_published_idx') is null
     or to_regclass('public.service_deliverables_request_idx') is null then
    raise exception 'STUDENT_DELIVERABLES_INDEX_MISSING';
  end if;

  select * into v_bucket
  from storage.buckets
  where id = 'eduken-service-deliverables';
  if not found then
    raise exception 'STUDENT_DELIVERABLES_STORAGE_BUCKET_MISSING';
  end if;
  if v_bucket.public is distinct from false then
    raise exception 'STUDENT_DELIVERABLES_BUCKET_MUST_BE_PRIVATE';
  end if;
  if v_bucket.file_size_limit <> 15728640 then
    raise exception 'STUDENT_DELIVERABLES_BUCKET_SIZE_LIMIT_INCORRECT';
  end if;
  if not ('application/pdf' = any(v_bucket.allowed_mime_types)) then
    raise exception 'STUDENT_DELIVERABLES_PDF_MIME_TYPE_NOT_ALLOWED';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname ilike '%deliverable%'
  ) then
    raise exception 'UNEXPECTED_PUBLIC_DELIVERABLE_STORAGE_POLICY';
  end if;
end;
$test$;


-- Exercise the RLS policy as two distinct authenticated students.
-- Seed two owned requests and one private unpublished document for each student.
insert into auth.users (id, email)
values ('22222222-2222-4222-8222-222222222222', 'student-b@example.test')
on conflict (id) do nothing;

insert into public.service_requests (id, user_id, status)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Completed'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'Completed')
on conflict (id) do nothing;

insert into public.service_deliverables
  (id, service_request_id, user_id, title, storage_path, original_filename, mime_type, file_size_bytes, published_at)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Student A result', 'student-a/result.pdf', 'result.pdf', 'application/pdf', 100, now()),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'Student B result', 'student-b/result.pdf', 'result.pdf', 'application/pdf', 100, now()),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Student A draft', 'student-a/draft.pdf', 'draft.pdf', 'application/pdf', 100, null)
on conflict (id) do nothing;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $student_a$
begin
  if (select count(*) from public.service_deliverables) <> 1
     or not exists (select 1 from public.service_deliverables where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')
     or exists (select 1 from public.service_deliverables where id in ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')) then
    raise exception 'STUDENT_A_RLS_ISOLATION_FAILED';
  end if;
end;
$student_a$;
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $student_b$
begin
  if (select count(*) from public.service_deliverables) <> 1
     or not exists (select 1 from public.service_deliverables where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd')
     or exists (select 1 from public.service_deliverables where id in ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')) then
    raise exception 'STUDENT_B_RLS_ISOLATION_FAILED';
  end if;
end;
$student_b$;
reset role;
commit;
