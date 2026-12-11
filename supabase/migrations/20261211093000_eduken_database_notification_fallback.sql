-- EDUKEN in-app notification fallback for content written outside the admin API.
-- The Edge Function already fans out alerts for service_role admin writes and handles OneSignal.
-- SQL-editor / direct database writes have no Edge Function side effect, so this trigger
-- creates the same idempotent private inbox record for those paths only.

create or replace function public.create_eduken_content_notification_fallback()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item jsonb;
  v_old jsonb;
  v_source_type text;
  v_source_key text;
  v_title text;
  v_body text;
  v_category_raw text;
  v_category text;
  v_slug text;
  v_url text;
begin
  v_item := to_jsonb(new);
  v_source_type := tg_table_name;

  -- Normal admin API requests use the service_role JWT; their Edge Function
  -- performs both inbox fan-out and optional browser push. Avoid double work.
  if current_setting('request.jwt.claim.role', true) = 'service_role' then
    return new;
  end if;

  if coalesce((v_item ->> 'is_published')::boolean, false) is not true then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    if coalesce((v_old ->> 'is_published')::boolean, false) then
      return new;
    end if;
  end if;

  v_source_key := v_source_type || ':' || coalesce(v_item ->> 'id', '');
  if v_source_key = v_source_type || ':' then
    return new;
  end if;

  v_category_raw := lower(coalesce(v_item ->> 'category', ''));
  v_category := case
    when v_source_type = 'admissions'
      or v_category_raw ~ '(jamb|utme|admission|caps|matriculation)' then 'admissions'
    when v_category_raw ~ '(scholarship|grant|bursary|fellowship)' then 'scholarships'
    when v_category_raw ~ '(job|internship|career|vacancy|employment)' then 'jobs'
    else 'updates'
  end;

  v_title := left(coalesce(nullif(v_item ->> 'title', ''), nullif(v_item ->> 'school', ''), 'New EDUKEN update'), 180);
  v_body := left(concat_ws(' · ',
    'Category: ' || v_category,
    case when nullif(v_item ->> 'deadline', '') is not null then 'Deadline: ' || (v_item ->> 'deadline') end,
    'Open EDUKEN CONSULT to view details.'
  ), 500);
  v_slug := regexp_replace(coalesce(v_item ->> 'slug', ''), '[^A-Za-z0-9_-]', '', 'g');
  v_url := case v_source_type
    when 'opportunities' then case when v_slug <> '' then '/opportunities/' || v_slug else '/opportunities' end
    when 'admissions' then case when v_slug <> '' then '/admissions/' || v_slug else '/admissions' end
    else case when v_slug <> '' then '/newsroom/' || v_slug else '/newsroom' end
  end;

  insert into public.notifications (user_id, title, body, read, category, url, source_key)
  select u.id, v_title, v_body, false, v_category, v_url, v_source_key
  from auth.users as u
  on conflict (user_id, source_key) do nothing;

  return new;
end;
$$;

revoke all on function public.create_eduken_content_notification_fallback() from public, anon, authenticated;

drop trigger if exists opportunities_student_notification_fallback on public.opportunities;
create trigger opportunities_student_notification_fallback
  after insert or update of is_published on public.opportunities
  for each row execute function public.create_eduken_content_notification_fallback();

drop trigger if exists admissions_student_notification_fallback on public.admissions;
create trigger admissions_student_notification_fallback
  after insert or update of is_published on public.admissions
  for each row execute function public.create_eduken_content_notification_fallback();

drop trigger if exists updates_student_notification_fallback on public.updates;
create trigger updates_student_notification_fallback
  after insert or update of is_published on public.updates
  for each row execute function public.create_eduken_content_notification_fallback();
