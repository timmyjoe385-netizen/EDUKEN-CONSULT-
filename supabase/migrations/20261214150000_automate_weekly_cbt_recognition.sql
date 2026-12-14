-- Automatically issue weekly CBT certificates for verified Top 3 students.
-- The job retries daily during the following competition week, so a late name
-- verification can still be picked up without asking the student to resubmit.
-- It only reads completed, server-graded full mocks and verified certificate names.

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

    if not found
       or v_profile.certificate_name_confirmed_at is null
       or nullif(btrim(v_profile.certificate_name), '') is null then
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
    'waiting_for_verified_name', v_waiting,
    'already_approved_or_issued', v_already_done,
    'conflicts_skipped', v_conflicts
  );
end;
$process$;

revoke all on function public.process_cbt_weekly_recognition(date)
  from public, anon, authenticated;
grant execute on function public.process_cbt_weekly_recognition(date)
  to service_role;

-- Supabase includes pg_cron. Run after the previous Monday-Sunday week has
-- completed, then retry daily so verified names are picked up automatically.
create extension if not exists pg_cron with schema pg_catalog;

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
    $command$select public.process_cbt_weekly_recognition(null);$command$
  );
end;
$schedule$;
