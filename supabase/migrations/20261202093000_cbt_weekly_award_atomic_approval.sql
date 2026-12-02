-- Make weekly certificate approval and both announcement records atomic and retry-safe.
-- Additive only; this migration is not applied to production by this PR.
create unique index if not exists cbt_student_notifications_award_once_idx
  on public.cbt_student_notifications (related_award_id)
  where related_award_id is not null;

create or replace function public.approve_cbt_weekly_award(
  p_user_id uuid, p_username_snapshot text, p_certificate_name_snapshot text,
  p_week_start date, p_week_end date, p_award_rank smallint, p_score integer,
  p_total integer, p_duration_seconds integer, p_submitted_at timestamptz,
  p_certificate_id text, p_approved_by uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  on conflict (week_start, award_rank) do nothing
  returning * into award_row;

  if not found then
    select * into award_row from public.cbt_weekly_awards
    where week_start = p_week_start and award_rank = p_award_rank for update;
    if award_row.user_id <> p_user_id or award_row.certificate_id <> p_certificate_id then
      raise exception 'This weekly position has already been approved for another student.'
        using errcode = '23505';
    end if;
  end if;

  insert into public.cbt_student_notifications (
    user_id, notification_type, title, message, target_path, related_award_id
  ) values (
    award_row.user_id, 'weekly_award', 'You''ve been recognised by EDUKEN!',
    'Congratulations! You have been approved as weekly CBT position #' ||
      award_row.award_rank::text ||
      '. Your certificate is being prepared in My Achievements.',
    '/student-arena', award_row.id
  )
  on conflict (related_award_id) where related_award_id is not null do nothing;

  insert into public.cbt_public_recognition_announcements (
    award_id, username_snapshot, week_start, week_end, award_rank,
    score, total, percentage, is_published, published_at
  ) values (
    award_row.id, award_row.username_snapshot, award_row.week_start, award_row.week_end,
    award_row.award_rank, award_row.score, award_row.total, award_row.percentage,
    true, coalesce(award_row.approved_at, now())
  )
  on conflict (award_id) do nothing;

  return jsonb_build_object(
    'id', award_row.id, 'certificate_id', award_row.certificate_id,
    'week_start', award_row.week_start, 'week_end', award_row.week_end,
    'award_rank', award_row.award_rank, 'score', award_row.score,
    'total', award_row.total, 'percentage', award_row.percentage,
    'status', award_row.status, 'approved_at', award_row.approved_at
  );
end;
$$;

revoke all on function public.approve_cbt_weekly_award(
  uuid, text, text, date, date, smallint, integer, integer, integer, timestamptz, text, uuid
) from public, anon, authenticated;
grant execute on function public.approve_cbt_weekly_award(
  uuid, text, text, date, date, smallint, integer, integer, integer, timestamptz, text, uuid
) to service_role;
