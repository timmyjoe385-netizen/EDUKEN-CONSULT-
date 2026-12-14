-- Promote an already-created pending award when the automated recognition
-- processor later confirms the student's name. The previous implementation
-- used ON CONFLICT DO NOTHING, then notified the student using the still-pending
-- row. That produced a congratulations notice without a visible certificate.
create or replace function public.approve_cbt_weekly_award(
  p_user_id uuid,
  p_username_snapshot text,
  p_certificate_name_snapshot text,
  p_week_start date,
  p_week_end date,
  p_award_rank smallint,
  p_score integer,
  p_total integer,
  p_duration_seconds integer,
  p_submitted_at timestamptz,
  p_certificate_id text,
  p_approved_by uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  award_row public.cbt_weekly_awards%rowtype;
begin
  if p_award_rank not between 1 and 3 or p_total <= 0 or p_score < 0
     or p_score > p_total or p_week_end < p_week_start
     or coalesce(trim(p_username_snapshot), '') = ''
     or coalesce(trim(p_certificate_name_snapshot), '') = ''
     or coalesce(trim(p_certificate_id), '') = '' then
    raise exception 'Invalid weekly award details.' using errcode = '22023';
  end if;

  insert into public.cbt_weekly_awards (
    user_id, username_snapshot, certificate_name_snapshot, week_start, week_end,
    award_rank, score, total, duration_seconds, submitted_at, certificate_id,
    status, approved_by, approved_at
  ) values (
    p_user_id, p_username_snapshot, p_certificate_name_snapshot, p_week_start, p_week_end,
    p_award_rank, p_score, p_total, p_duration_seconds, p_submitted_at, p_certificate_id,
    'approved', p_approved_by, now()
  )
  on conflict (week_start, award_rank) do update
    set username_snapshot = excluded.username_snapshot,
        certificate_name_snapshot = excluded.certificate_name_snapshot,
        score = excluded.score,
        total = excluded.total,
        duration_seconds = excluded.duration_seconds,
        submitted_at = excluded.submitted_at,
        status = 'approved',
        approved_by = coalesce(excluded.approved_by, public.cbt_weekly_awards.approved_by),
        approved_at = coalesce(public.cbt_weekly_awards.approved_at, now())
    where public.cbt_weekly_awards.user_id = excluded.user_id
      and public.cbt_weekly_awards.certificate_id = excluded.certificate_id
      and public.cbt_weekly_awards.status = 'pending'
  returning * into award_row;

  if not found then
    select * into award_row
    from public.cbt_weekly_awards
    where week_start = p_week_start and award_rank = p_award_rank
    for update;

    if not found or award_row.user_id <> p_user_id
       or award_row.certificate_id <> p_certificate_id
       or award_row.status not in ('approved', 'issued') then
      raise exception 'This weekly position is already assigned or cannot be approved.'
        using errcode = '23505';
    end if;
  end if;

  insert into public.cbt_student_notifications (
    user_id, notification_type, title, message, target_path, related_award_id
  ) values (
    award_row.user_id, 'weekly_award', 'Your EDUKEN certificate is ready!',
    'Your weekly CBT award has been approved. Open My Achievements to view and download your certificate.',
    '/student-arena', award_row.id
  )
  on conflict (related_award_id) where related_award_id is not null do update
    set title = excluded.title,
        message = excluded.message,
        target_path = excluded.target_path;

  insert into public.cbt_public_recognition_announcements (
    award_id, username_snapshot, week_start, week_end, award_rank,
    score, total, percentage, is_published, published_at
  ) values (
    award_row.id, award_row.username_snapshot, award_row.week_start, award_row.week_end,
    award_row.award_rank, award_row.score, award_row.total, award_row.percentage,
    true, coalesce(award_row.approved_at, now())
  )
  on conflict (award_id) do update
    set is_published = true,
        published_at = coalesce(public.cbt_public_recognition_announcements.published_at, now());

  return jsonb_build_object(
    'id', award_row.id, 'certificate_id', award_row.certificate_id,
    'week_start', award_row.week_start, 'week_end', award_row.week_end,
    'award_rank', award_row.award_rank, 'score', award_row.score,
    'total', award_row.total, 'percentage', award_row.percentage,
    'status', award_row.status, 'approved_at', award_row.approved_at
  );
end;
$function$;


-- Immediately retry every week that already has a pending award. This makes
-- verified winners' certificates appear as soon as this migration is deployed,
-- instead of waiting for the next overnight cron run. Unconfirmed names remain
-- pending because process_cbt_weekly_recognition enforces confirmation.
do $retry_pending$
declare
  v_week_start date;
begin
  for v_week_start in
    select distinct week_start
    from public.cbt_weekly_awards
    where status = 'pending'
    order by week_start
  loop
    perform public.process_cbt_weekly_recognition(v_week_start);
  end loop;
end;
$retry_pending$;
