-- Persistent student mistake notebook with event-level idempotency.
create table if not exists public.cbt_mistake_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_session_id uuid not null references public.cbt_attempt_sessions(id) on delete cascade,
  question_id text not null,
  created_at timestamptz not null default now(),
  unique (attempt_session_id, question_id)
);

create table if not exists public.cbt_mistake_notebook (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  subject text not null default '',
  question_snapshot jsonb not null,
  last_selected_answer text,
  times_wrong integer not null default 1 check (times_wrong > 0),
  first_missed_at timestamptz not null default now(),
  last_missed_at timestamptz not null default now(),
  resolved_at timestamptz,
  source_attempt_session_id uuid references public.cbt_attempt_sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, question_id)
);

create index if not exists cbt_mistake_notebook_user_open_idx
  on public.cbt_mistake_notebook (user_id, last_missed_at desc)
  where resolved_at is null;
create index if not exists cbt_mistake_events_user_idx
  on public.cbt_mistake_events (user_id, created_at desc);

alter table public.cbt_mistake_events enable row level security;
alter table public.cbt_mistake_notebook enable row level security;
revoke all on public.cbt_mistake_events from anon, authenticated;
revoke all on public.cbt_mistake_notebook from anon, authenticated;
grant all on public.cbt_mistake_events to service_role;
grant all on public.cbt_mistake_notebook to service_role;

create or replace function public.record_cbt_mistake(
  p_user_id uuid,
  p_attempt_session_id uuid,
  p_question_id text,
  p_subject text,
  p_question_snapshot jsonb,
  p_selected_answer text,
  p_missed_at timestamptz
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_event uuid;
begin
  if p_user_id is null or p_attempt_session_id is null or nullif(trim(p_question_id), '') is null then
    raise exception 'Invalid mistake record.';
  end if;

  insert into public.cbt_mistake_events (user_id, attempt_session_id, question_id)
  values (p_user_id, p_attempt_session_id, p_question_id)
  on conflict (attempt_session_id, question_id) do nothing
  returning id into inserted_event;

  if inserted_event is null then
    return false;
  end if;

  insert into public.cbt_mistake_notebook (
    user_id, question_id, subject, question_snapshot, last_selected_answer,
    times_wrong, first_missed_at, last_missed_at, source_attempt_session_id,
    resolved_at, updated_at
  ) values (
    p_user_id, p_question_id, coalesce(p_subject, ''), coalesce(p_question_snapshot, '{}'::jsonb),
    p_selected_answer, 1, coalesce(p_missed_at, now()), coalesce(p_missed_at, now()),
    p_attempt_session_id, null, now()
  )
  on conflict (user_id, question_id) do update set
    subject = excluded.subject,
    question_snapshot = excluded.question_snapshot,
    last_selected_answer = excluded.last_selected_answer,
    times_wrong = public.cbt_mistake_notebook.times_wrong + 1,
    last_missed_at = excluded.last_missed_at,
    source_attempt_session_id = excluded.source_attempt_session_id,
    resolved_at = null,
    updated_at = now();

  return true;
end;
$$;

revoke all on function public.record_cbt_mistake(uuid, uuid, text, text, jsonb, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_cbt_mistake(uuid, uuid, text, text, jsonb, text, timestamptz) to service_role;
