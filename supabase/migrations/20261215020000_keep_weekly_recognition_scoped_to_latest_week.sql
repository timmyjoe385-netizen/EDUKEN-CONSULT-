-- Keep automatic issuance scoped to the latest completed week.
-- Older weeks remain manually selectable in the admin recognition screen so
-- unannounced historical weeks are never automatically backfilled as awards.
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
