-- Distinguish the smaller daily practice sessions from standard 40/50-question subject practice.
-- Existing sessions and history remain standard by default.
alter table public.cbt_attempt_sessions
  add column if not exists activity_type text not null default 'standard';

alter table public.cbt_attempts
  add column if not exists activity_type text not null default 'standard';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.cbt_attempt_sessions'::regclass
      and conname = 'cbt_attempt_sessions_activity_type_check'
  ) then
    alter table public.cbt_attempt_sessions
      add constraint cbt_attempt_sessions_activity_type_check
      check (activity_type in ('standard', 'daily'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.cbt_attempts'::regclass
      and conname = 'cbt_attempts_activity_type_check'
  ) then
    alter table public.cbt_attempts
      add constraint cbt_attempts_activity_type_check
      check (activity_type in ('standard', 'daily'));
  end if;
end
$$;

create index if not exists cbt_attempts_daily_practice_idx
  on public.cbt_attempts (user_id, submitted_at desc)
  where activity_type = 'daily' and user_id is not null;
