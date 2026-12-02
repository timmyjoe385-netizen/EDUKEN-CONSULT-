-- EDUKEN weekly CBT recognition foundation.
-- Additive only: keeps existing student usernames and public leaderboard privacy intact.
alter table public.cbt_student_profiles
  add column if not exists certificate_name text,
  add column if not exists certificate_name_confirmed_at timestamptz;

create table if not exists public.cbt_weekly_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  username_snapshot text not null,
  certificate_name_snapshot text not null,
  week_start date not null,
  week_end date not null,
  award_rank smallint not null check (award_rank between 1 and 3),
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  percentage numeric(5,2) generated always as (round(score::numeric / total * 100, 2)) stored,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  submitted_at timestamptz not null,
  certificate_id text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','issued','revoked')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  constraint cbt_weekly_awards_week_rank_unique unique (week_start, award_rank),
  constraint cbt_weekly_awards_week_dates check (week_end >= week_start),
  constraint cbt_weekly_awards_approval_consistency check (
    (status in ('pending','revoked') and approved_at is null) or
    (status in ('approved','issued') and approved_at is not null)
  )
);

create index if not exists cbt_weekly_awards_user_history_idx
  on public.cbt_weekly_awards (user_id, week_start desc);
create index if not exists cbt_weekly_awards_public_history_idx
  on public.cbt_weekly_awards (status, week_start desc, award_rank);

alter table public.cbt_weekly_awards enable row level security;
revoke all on public.cbt_weekly_awards from public, anon, authenticated;
grant select, insert, update, delete on public.cbt_weekly_awards to service_role;

-- Candidates are derived from completed, server-graded full mock attempts only.
-- This function deliberately returns usernames, not real names.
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
      coalesce(p_week_start, date_trunc('week', now())::date - 7) as starts_on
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
      and a.submitted_at >= b.starts_on::timestamptz
      and a.submitted_at < (b.starts_on + 7)::timestamptz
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

revoke all on function public.cbt_weekly_top_three_candidates(date) from public, anon, authenticated;
grant execute on function public.cbt_weekly_top_three_candidates(date) to service_role;

-- Recognition notifications are separate from opt-in public email subscriptions.
create table if not exists public.cbt_student_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type in ('weekly_award')),
  title text not null,
  message text not null,
  target_path text not null default '/student-arena',
  related_award_id uuid references public.cbt_weekly_awards(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists cbt_student_notifications_user_created_idx
  on public.cbt_student_notifications (user_id, created_at desc);
alter table public.cbt_student_notifications enable row level security;
revoke all on public.cbt_student_notifications from public, anon, authenticated;
grant select on public.cbt_student_notifications to authenticated;
grant update (is_read) on public.cbt_student_notifications to authenticated;
create policy "Students read only their own CBT notifications"
  on public.cbt_student_notifications for select to authenticated
  using (auth.uid() = user_id);
create policy "Students mark only their own CBT notifications read"
  on public.cbt_student_notifications for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.cbt_public_recognition_announcements (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null unique references public.cbt_weekly_awards(id) on delete cascade,
  username_snapshot text not null,
  week_start date not null,
  week_end date not null,
  award_rank smallint not null check (award_rank between 1 and 3),
  score integer not null,
  total integer not null,
  percentage numeric(5,2) not null,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cbt_public_recognition_week_idx
  on public.cbt_public_recognition_announcements (week_start desc, award_rank);
alter table public.cbt_public_recognition_announcements enable row level security;
revoke all on public.cbt_public_recognition_announcements from public, anon, authenticated;
grant select on public.cbt_public_recognition_announcements to anon, authenticated;
create policy "Anyone can view published weekly recognition announcements"
  on public.cbt_public_recognition_announcements for select to anon, authenticated
  using (is_published = true);
