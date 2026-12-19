-- Align Student Arena weekly leaderboard and champion windows with the Nigeria calendar.
-- The award-ranking RPC already uses Africa/Lagos; this brings the public Arena views
-- onto the same Monday-to-Sunday boundary without changing stored attempts or awards.

create or replace function public.cbt_student_leaderboard(
  p_scope text,
  p_subject text default null,
  p_period text default 'week',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  rank bigint,
  username text,
  score integer,
  total integer,
  percentage numeric,
  duration_seconds integer,
  submitted_at timestamptz,
  participant_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_scope not in ('national','subject') then
    raise exception 'Invalid leaderboard scope';
  end if;
  if p_period not in ('week','all-time') then
    raise exception 'Invalid leaderboard period';
  end if;
  if p_scope = 'subject' and (p_subject is null or length(trim(p_subject)) = 0) then
    raise exception 'Subject is required';
  end if;
  if p_limit < 1 or p_limit > 100 or p_offset < 0 then
    raise exception 'Invalid pagination';
  end if;

  if p_scope = 'national' then
    return query
    with bounds as (
      select date_trunc('week', now() at time zone 'Africa/Lagos')
        at time zone 'Africa/Lagos' as week_starts_at
    ), eligible as (
      select a.user_id, a.score, a.total, a.duration_seconds, a.submitted_at,
             row_number() over (
               partition by a.user_id
               order by (a.score::numeric / nullif(a.total,0)) desc,
                        a.score desc, a.duration_seconds asc nulls last, a.submitted_at asc
             ) as personal_choice
      from public.cbt_attempts a
      join public.cbt_student_profiles p on p.user_id = a.user_id
      cross join bounds b
      where a.user_id is not null and a.mode = 'mock' and a.total = 180
        and (p_period = 'all-time' or a.submitted_at >= b.week_starts_at)
    ), best as (
      select e.* from eligible e where e.personal_choice = 1
    ), ranked as (
      select row_number() over (
               order by (b.score::numeric / nullif(b.total,0)) desc,
                        b.score desc, b.duration_seconds asc nulls last, b.submitted_at asc
             ) as position,
             p.username, b.score, b.total,
             round((b.score::numeric / nullif(b.total,0)) * 100, 2) as pct,
             b.duration_seconds, b.submitted_at,
             count(*) over () as total_people
      from best b join public.cbt_student_profiles p on p.user_id = b.user_id
    )
    select r.position, r.username, r.score, r.total, r.pct, r.duration_seconds,
           r.submitted_at, r.total_people
    from ranked r
    order by r.position
    limit p_limit offset p_offset;
  else
    return query
    with bounds as (
      select date_trunc('week', now() at time zone 'Africa/Lagos')
        at time zone 'Africa/Lagos' as week_starts_at
    ), eligible as (
      select s.user_id, s.score, s.total, s.duration_seconds, s.submitted_at,
             row_number() over (
               partition by s.user_id
               order by (s.score::numeric / nullif(s.total,0)) desc,
                        s.score desc, s.duration_seconds asc nulls last, s.submitted_at asc
             ) as personal_choice
      from public.cbt_attempt_subject_scores s
      join public.cbt_student_profiles p on p.user_id = s.user_id
      cross join bounds b
      where s.subject = p_subject and s.total >= 20
        and (p_period = 'all-time' or s.submitted_at >= b.week_starts_at)
    ), best as (
      select e.* from eligible e where e.personal_choice = 1
    ), ranked as (
      select row_number() over (
               order by (b.score::numeric / nullif(b.total,0)) desc,
                        b.score desc, b.duration_seconds asc nulls last, b.submitted_at asc
             ) as position,
             p.username, b.score, b.total,
             round((b.score::numeric / nullif(b.total,0)) * 100, 2) as pct,
             b.duration_seconds, b.submitted_at,
             count(*) over () as total_people
      from best b join public.cbt_student_profiles p on p.user_id = b.user_id
    )
    select r.position, r.username, r.score, r.total, r.pct, r.duration_seconds,
           r.submitted_at, r.total_people
    from ranked r
    order by r.position
    limit p_limit offset p_offset;
  end if;
end;
$$;

create or replace function public.cbt_student_weekly_champions()
returns table (
  category text,
  username text,
  score integer,
  total integer,
  percentage numeric,
  detail text,
  attempts_count bigint
)
language sql
security definer
set search_path = ''
as $$
  with bounds as (
    select date_trunc('week', now() at time zone 'Africa/Lagos')
      at time zone 'Africa/Lagos' as week_starts_at
  ),
  weekly as (
    select a.user_id, p.username, a.score, a.total, a.duration_seconds, a.submitted_at,
      round(a.score::numeric / nullif(a.total, 0) * 100, 2) as pct
    from public.cbt_attempts a
    join public.cbt_student_profiles p on p.user_id = a.user_id
    cross join bounds b
    where a.mode = 'mock' and a.total = 180
      and a.submitted_at >= b.week_starts_at
  ),
  top_performer as (
    select 'top-performer'::text as category, w.username, w.score, w.total, w.pct as percentage,
      'Highest qualifying mock score this week'::text as detail, 1::bigint as attempts_count
    from weekly w
    order by w.pct desc, w.score desc, w.duration_seconds asc nulls last, w.submitted_at asc
    limit 1
  ),
  per_student as (
    select w.user_id, w.username, count(*)::bigint as attempts_count,
      (array_agg(w.pct order by w.submitted_at asc))[1] as first_pct,
      (array_agg(w.pct order by w.submitted_at desc))[1] as latest_pct,
      (array_agg(w.score order by w.submitted_at desc))[1] as latest_score,
      (array_agg(w.total order by w.submitted_at desc))[1] as latest_total,
      avg(w.pct) as average_pct,
      coalesce(stddev_pop(w.pct), 0) as variation
    from weekly w
    group by w.user_id, w.username
    having count(*) >= 2
  ),
  improved as (
    select 'most-improved'::text as category, p.username,
      p.latest_score as score, p.latest_total as total, p.latest_pct as percentage,
      ('Improved ' || round(p.latest_pct - p.first_pct, 2)::text || ' percentage points across this week')::text as detail,
      p.attempts_count
    from per_student p
    order by (p.latest_pct - p.first_pct) desc, p.latest_pct desc, p.attempts_count desc, p.username asc
    limit 1
  ),
  consistent as (
    select 'most-consistent'::text as category, p.username,
      p.latest_score as score, p.latest_total as total, p.average_pct as percentage,
      ('Average ' || round(p.average_pct, 2)::text || '% across ' || p.attempts_count::text || ' qualifying mocks')::text as detail,
      p.attempts_count
    from per_student p
    order by p.variation asc, p.average_pct desc, p.attempts_count desc, p.username asc
    limit 1
  )
  select * from top_performer
  union all select * from improved
  union all select * from consistent;
$$;

revoke all on function public.cbt_student_leaderboard(text,text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.cbt_student_leaderboard(text,text,text,integer,integer) to service_role;
revoke all on function public.cbt_student_weekly_champions() from public, anon, authenticated;
grant execute on function public.cbt_student_weekly_champions() to service_role;
