create table if not exists public.cbt_question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  student_username text,
  question_id text not null,
  subject text not null,
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  selected_option integer,
  reason text not null check (reason in ('incorrect_answer','unclear_question','wrong_options','duplicate_question','formatting_issue','other')),
  details text,
  attempt_token text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cbt_question_reports_status_created_idx
  on public.cbt_question_reports(status, created_at desc);
create index if not exists cbt_question_reports_user_created_idx
  on public.cbt_question_reports(user_id, created_at desc);
alter table public.cbt_question_reports enable row level security;
revoke all on public.cbt_question_reports from anon, authenticated;
grant all on public.cbt_question_reports to service_role;
