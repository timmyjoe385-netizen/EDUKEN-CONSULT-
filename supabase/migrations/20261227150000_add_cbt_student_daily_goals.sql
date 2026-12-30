create table if not exists public.cbt_student_daily_goals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  target_questions integer not null default 20 check (target_questions in (10,20,30,40,50)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cbt_student_daily_goals enable row level security;
revoke all on public.cbt_student_daily_goals from anon, authenticated;
grant all on public.cbt_student_daily_goals to service_role;
