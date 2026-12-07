-- Keep weekly CBT competition boundaries aligned to the Nigeria local calendar.
-- PostgreSQL stores timestamptz in UTC; convert Nigeria-local midnight explicitly.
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
language sql
security definer
set search_path = ''
as $$
  with bounds as (
    select
      coalesce(
        p_week_start,
        date_trunc('week', now() at time zone 'Africa/Lagos')::date - 7
      ) as starts_on
  ),
  eligible as (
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
    cross join bounds b
    where a.user_id is not null
      and a.mode = 'mock'
      and a.total = 180
      and a.submitted_at >= (b.starts_on::timestamp at time zone 'Africa/Lagos')
      and a.submitted_at < ((b.starts_on + 7)::timestamp at time zone 'Africa/Lagos')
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
    (select starts_on from bounds),
    (select starts_on + 6 from bounds)
  from ranked r
  where r.award_rank <= 3
  order by r.award_rank;
$$;
