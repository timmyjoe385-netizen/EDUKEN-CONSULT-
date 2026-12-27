-- Restore end-to-end automatic weekly CBT recognition.
-- A student's own submitted full certificate name is their confirmation.
-- Admin approval is not part of the weekly award path. Missing names remain
-- safely on hold; the system never invents or guesses a recipient name.
-- The existing daily Africa/Lagos cron retries completed weeks automatically.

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
  v_candidate record;
  v_profile record;
  v_has_student_submitted_name boolean;
  v_certificate_id text;
  v_award jsonb;
  v_created integer := 0;
  v_waiting integer := 0;
  v_already_done integer := 0;
  v_conflicts integer := 0;
  v_award_existed boolean;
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

  for v_candidate in
    select *
    from public.cbt_weekly_top_three_candidates(v_week_start)
    order by award_rank
  loop
    select p.certificate_name, p.certificate_name_confirmed_at
      into v_profile
    from public.cbt_student_profiles p
    where p.user_id = v_candidate.user_id;

    if not found then
      v_waiting := v_waiting + 1;
      continue;
    end if;

    -- Only the student's own portal submission is automatic confirmation.
    -- Legacy-profile and admin-recovered names remain held for explicit review.
    if v_profile.certificate_name_confirmed_at is null then
      select exists (
        select 1
        from public.cbt_certificate_name_submissions s
        where s.user_id = v_candidate.user_id
          and s.status = 'pending'
          and s.submission_source = 'student_portal'
      ) into v_has_student_submitted_name;

      if not v_has_student_submitted_name then
        v_waiting := v_waiting + 1;
        continue;
      end if;

      begin
        perform public.verify_cbt_certificate_name_submission(
          v_candidate.user_id,
          null::uuid
        );
      exception
        when sqlstate 'P0001' then
          -- No submitted name exists yet; hold the award until the student
          -- supplies one. Do not guess from the EDUKEN username.
          v_waiting := v_waiting + 1;
          continue;
      end;

      select p.certificate_name, p.certificate_name_confirmed_at
        into v_profile
      from public.cbt_student_profiles p
      where p.user_id = v_candidate.user_id;
    end if;

    if v_profile.certificate_name_confirmed_at is null
       or nullif(btrim(v_profile.certificate_name), '') is null then
      v_waiting := v_waiting + 1;
      continue;
    end if;

    -- A previously confirmed legacy/admin-recovered profile name is not
    -- sufficient by itself. Require a verified name matching the student's
    -- own portal submission before issuing any certificate.
    select exists (
      select 1
      from public.cbt_certificate_name_submissions s
      where s.user_id = v_candidate.user_id
        and s.status = 'verified'
        and s.submission_source = 'student_portal'
        and btrim(s.submitted_name) = btrim(v_profile.certificate_name)
    ) into v_has_student_submitted_name;

    if not v_has_student_submitted_name then
      v_waiting := v_waiting + 1;
      continue;
    end if;

    v_certificate_id :=
      'EDUKEN-CBT-' || extract(year from v_week_start)::integer::text ||
      '-' || to_char(v_week_start, 'YYYYMMDD') || '-' ||
      v_candidate.award_rank::text;

    select exists (
      select 1 from public.cbt_weekly_awards a
      where a.week_start = v_candidate.week_start
        and a.award_rank = v_candidate.award_rank
    ) into v_award_existed;

    begin
      v_award := public.approve_cbt_weekly_award(
        v_candidate.user_id,
        v_candidate.username,
        v_profile.certificate_name,
        v_candidate.week_start,
        v_candidate.week_end,
        v_candidate.award_rank::smallint,
        v_candidate.score,
        v_candidate.total,
        v_candidate.duration_seconds,
        v_candidate.submitted_at,
        v_certificate_id,
        null::uuid
      );

      if v_award is not null and not v_award_existed then
        v_created := v_created + 1;
      end if;
    exception
      when unique_violation then
        -- Another student already owns this week's position. Never overwrite it.
        v_conflicts := v_conflicts + 1;
    end;
  end loop;

  select count(*)::integer into v_already_done
  from public.cbt_weekly_awards a
  where a.week_start = v_week_start
    and a.status in ('approved', 'issued');

  return jsonb_build_object(
    'week_start', v_week_start,
    'week_end', v_week_start + 6,
    'newly_processed', v_created,
    'waiting_for_student_name', v_waiting,
    'already_approved_or_issued', v_already_done,
    'conflicts_skipped', v_conflicts,
    'issued_automatically', true
  );
end;
$process$;

revoke all on function public.process_cbt_weekly_recognition(date)
  from public, anon, authenticated;
grant execute on function public.process_cbt_weekly_recognition(date)
  to service_role;

-- Reprocess every completed competition week, not just the most recent one.
-- This lets late certificate-name submissions be picked up automatically even
-- if a student submits their name several weeks after the competition.
create or replace function public.process_all_cbt_weekly_recognition()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $all_weeks$
declare
  v_first_week date;
  v_latest_week date := date_trunc('week', timezone('Africa/Lagos', now()))::date - 7;
  v_week_start date;
  v_result jsonb;
  v_results jsonb := '[]'::jsonb;
  v_weeks_processed integer := 0;
begin
  select date_trunc('week', min(a.submitted_at at time zone 'Africa/Lagos'))::date
    into v_first_week
  from public.cbt_attempts a
  where a.mode = 'mock'
    and a.total = 180
    and a.user_id is not null;

  if v_first_week is null or v_first_week > v_latest_week then
    return jsonb_build_object(
      'weeks_processed', 0,
      'week_results', v_results,
      'issued_automatically', true
    );
  end if;

  for v_week_start in
    select generate_series(v_first_week, v_latest_week, interval '7 days')::date
  loop
    v_result := public.process_cbt_weekly_recognition(v_week_start);
    v_results := v_results || jsonb_build_array(v_result);
    v_weeks_processed := v_weeks_processed + 1;
  end loop;

  return jsonb_build_object(
    'weeks_processed', v_weeks_processed,
    'week_results', v_results,
    'issued_automatically', true
  );
end;
$all_weeks$;

revoke all on function public.process_all_cbt_weekly_recognition()
  from public, anon, authenticated;
grant execute on function public.process_all_cbt_weekly_recognition()
  to service_role;

-- Ensure the existing daily job runs the all-weeks automatic processor.
-- pg_cron is already enabled by EDUKEN's original recognition migration.

do $schedule$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'eduken-weekly-cbt-recognition';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'eduken-weekly-cbt-recognition',
    '15 1 * * *',
    $command$select public.process_all_cbt_weekly_recognition();$command$
  );
end;
$schedule$;
