-- Restore the intended EDUKEN approval workflow.
-- Students submit a proposed certificate name; only an admin verifies it.
-- The nightly processor may identify eligible candidates but must never issue awards.

create or replace function public.submit_cbt_certificate_name(
  p_user_id uuid,
  p_username text,
  p_submitted_name text,
  p_submission_source text default 'student_portal'
)
returns table (
  submission_id uuid,
  submitted_name text,
  status text,
  submitted_at timestamptz,
  submission_source text
)
language plpgsql
security definer
set search_path = ''
as $submit$
declare
  v_id uuid;
  v_submitted_at timestamptz;
begin
  if nullif(btrim(p_username), '') is null or nullif(btrim(p_submitted_name), '') is null then
    raise exception 'A student username and full certificate name are required.';
  end if;
  if p_submission_source not in ('student_portal', 'admin_recovered') then
    raise exception 'Invalid certificate-name submission source.';
  end if;

  insert into public.cbt_certificate_name_submissions
    (user_id, username_snapshot, submitted_name, status, submission_source, reviewed_at)
  values
    (p_user_id, btrim(p_username), btrim(p_submitted_name), 'pending', p_submission_source, null)
  returning id, cbt_certificate_name_submissions.submitted_at
    into v_id, v_submitted_at;

  update public.cbt_student_profiles
  set certificate_name = btrim(p_submitted_name),
      certificate_name_confirmed_at = null
  where user_id = p_user_id
    and certificate_name_confirmed_at is null;

  if not found then
    raise exception 'The student profile is missing or the certificate name is already verified.';
  end if;

  return query
    select v_id, btrim(p_submitted_name), 'pending'::text, v_submitted_at, p_submission_source;
exception
  when unique_violation then
    raise exception 'A certificate-name submission is already on file for this student.'
      using errcode = '23505';
end;
$submit$;

revoke all on function public.submit_cbt_certificate_name(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_cbt_certificate_name(uuid, text, text, text)
  to service_role;

-- The scheduled task is retained for operational monitoring, but its job is
-- deliberately limited to identifying eligible winners awaiting admin action.
create or replace function public.process_cbt_weekly_recognition(
  p_week_start date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $process$
declare
  v_local_today date := timezone('Africa/Lagos', now())::date;
  v_week_start date;
  v_eligible integer := 0;
  v_waiting_names integer := 0;
  v_waiting_admin integer := 0;
begin
  v_week_start := coalesce(
    p_week_start,
    v_local_today - (extract(isodow from v_local_today)::integer - 1) - 7
  );

  if extract(isodow from v_week_start)::integer <> 1 then
    raise exception 'The competition week must start on Monday.' using errcode = '22023';
  end if;
  if v_week_start + 7 > v_local_today then
    raise exception 'The competition week must be fully completed in Africa/Lagos time.' using errcode = '22023';
  end if;

  select count(*)::integer into v_eligible
  from public.cbt_weekly_top_three_candidates(v_week_start);

  select count(*)::integer into v_waiting_names
  from public.cbt_weekly_top_three_candidates(v_week_start) c
  left join public.cbt_student_profiles p on p.user_id = c.user_id
  where p.certificate_name_confirmed_at is null
     or nullif(btrim(p.certificate_name), '') is null;

  select count(*)::integer into v_waiting_admin
  from public.cbt_weekly_top_three_candidates(v_week_start) c
  join public.cbt_student_profiles p on p.user_id = c.user_id
  where p.certificate_name_confirmed_at is not null
    and nullif(btrim(p.certificate_name), '') is not null
    and not exists (
      select 1 from public.cbt_weekly_awards a
      where a.week_start = c.week_start
        and a.award_rank = c.award_rank
        and a.user_id = c.user_id
        and a.status in ('approved', 'issued')
    );

  return jsonb_build_object(
    'week_start', v_week_start,
    'week_end', v_week_start + 6,
    'eligible_candidates', v_eligible,
    'waiting_for_admin_name_review', v_waiting_names,
    'waiting_for_admin_award_approval', v_waiting_admin,
    'issued_automatically', false
  );
end;
$process$;

revoke all on function public.process_cbt_weekly_recognition(date)
  from public, anon, authenticated;
grant execute on function public.process_cbt_weekly_recognition(date)
  to service_role;
