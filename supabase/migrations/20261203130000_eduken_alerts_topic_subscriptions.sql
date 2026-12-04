-- EDUKEN ALERTS: create the per-student topic preference table.
-- The Edge Function is the only supported access path; students never access
-- this table directly from PostgREST.

create table if not exists public.topic_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null check (topic in (
    'Scholarships',
    'Jobs',
    'Internships',
    'Admissions',
    'Grants',
    'Fellowships',
    'Competitions',
    'Remote Jobs'
  )),
  created_at timestamptz not null default now(),
  constraint topic_subscriptions_user_topic_unique unique (user_id, topic)
);

create index if not exists topic_subscriptions_user_id_idx
  on public.topic_subscriptions (user_id);

alter table public.topic_subscriptions enable row level security;
revoke all on table public.topic_subscriptions from public, anon, authenticated;
grant all on table public.topic_subscriptions to service_role;

comment on table public.topic_subscriptions is
  'Optional student topic preferences for EDUKEN alerts; accessed only through the authenticated Edge Function.';
