-- Prevent EDUKEN weekly recognition from accepting arbitrary seven-day windows.
-- Competition weeks are Monday-Sunday in Africa/Lagos, and only completed weeks
-- may be reviewed or approved. This prevents a Saturday date such as 2026-12-05
-- from being treated as a separate competition week.
create or replace function public.cbt_weekly_top_three_candidates(p_week_start date default null)
returns table (
  user_id uuid,
  username text,
  award_rank integer,
  score integer,
  total integer,
  percentage numeric,
  duration_seconds integer,
  submitted_at timestamptz,
  week_start date,
  week_end date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  starts_on date;
  lagos_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  if p_week_start is not null and extract(isodow from p_week_start) <> 1 then
    raise exception 'Competition week must start on a Monday (Nigeria time).'
      using errcode = '22023';
  end if;

  starts_on := coalesce(
    p_week_start,
    date_trunc('week', now() at time zone 'Africa/Lagos')::date - 7
  );

  if starts_on + 6 >= lagos_today then
    raise exception 'Only a fully completed Monday-Sunday competition week can be reviewed.'
      using errcode = '22023';
  end if;

  return query
  with eligible as (
    select
      a.user_id, p.username, a.score, a.total, a.duration_seconds, a.submitted_at,
      row_number() over (
        partition by a.user_id
        order by
          (a.score::numeric / nullif(a.total, 0)) desc,
          a.score desc,
          a.duration_seconds asc nulls last,
          a.submitted_at asc
      ) as personal_best
    from public.cbt_attempts a
    join public.cbt_student_profiles p on p.user_id = a.user_id
    where a.user_id is not null
      and a.mode = 'mock'
      and a.total = 180
      and a.submitted_at >= (starts_on::timestamp at time zone 'Africa/Lagos')
      and a.submitted_at < ((starts_on + 7)::timestamp at time zone 'Africa/Lagos')
  ),
  best_per_student as (
    select * from eligible where personal_best = 1
  ),
  ranked as (
    select
      b.*,
      row_number() over (
        order by
          (b.score::numeric / nullif(b.total, 0)) desc,
          b.score desc,
          b.duration_seconds asc nulls last,
          b.submitted_at asc,
          b.username asc
      ) as award_rank
    from best_per_student b
  )
  select
    r.user_id, r.username, r.award_rank::integer, r.score, r.total,
    round(r.score::numeric / nullif(r.total, 0) * 100, 2),
    r.duration_seconds, r.submitted_at,
    starts_on, starts_on + 6
  from ranked r
  where r.award_rank <= 3
  order by r.award_rank;
end;
$$;

revoke all on function public.cbt_weekly_top_three_candidates(date) from public, anon, authenticated;
grant execute on function public.cbt_weekly_top_three_candidates(date) to service_role;
