-- Retry recognition for every completed competition week, not only the most recent one.
-- This ensures a student who confirms their certificate name weeks later is
-- picked up automatically for their original week without replacing later winners.

create or replace function public.process_all_completed_cbt_recognition_weeks()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $retry$
declare
  v_first_week date;
  v_last_week date;
  v_week_start date;
  v_result jsonb;
  v_weeks_processed integer := 0;
  v_new_awards integer := 0;
  v_waiting_for_names integer := 0;
  v_conflicts integer := 0;
begin
  select date_trunc(
    'week',
    min(a.submitted_at at time zone 'Africa/Lagos')
  )::date
  into v_first_week
  from public.cbt_attempts a
  where a.user_id is not null
    and a.mode = 'mock'
    and a.total = 180;

  if v_first_week is null then
    return jsonb_build_object(
      'weeks_processed', 0,
      'newly_processed', 0,
      'waiting_for_verified_name', 0,
      'conflicts_skipped', 0
    );
  end if;

  v_last_week := date_trunc(
    'week',
    now() at time zone 'Africa/Lagos'
  )::date - 7;

  for v_week_start in
    select generated_week::date
    from generate_series(
      v_first_week::timestamp,
      v_last_week::timestamp,
      interval '7 days'
    ) as generated_week
  loop
    v_result := public.process_cbt_weekly_recognition(v_week_start);
    v_weeks_processed := v_weeks_processed + 1;
    v_new_awards := v_new_awards
      + coalesce((v_result ->> 'newly_processed')::integer, 0);
    v_waiting_for_names := v_waiting_for_names
      + coalesce((v_result ->> 'waiting_for_verified_name')::integer, 0);
    v_conflicts := v_conflicts
      + coalesce((v_result ->> 'conflicts_skipped')::integer, 0);
  end loop;

  return jsonb_build_object(
    'weeks_processed', v_weeks_processed,
    'newly_processed', v_new_awards,
    'waiting_for_verified_name', v_waiting_for_names,
    'conflicts_skipped', v_conflicts
  );
end;
$retry$;

revoke all on function public.process_all_completed_cbt_recognition_weeks()
  from public, anon, authenticated;
grant execute on function public.process_all_completed_cbt_recognition_weeks()
  to service_role;

-- Replace the latest-week-only schedule with a daily retry across all completed weeks.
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
    $command$select public.process_all_completed_cbt_recognition_weeks();$command$
  );
end;
$schedule$;
