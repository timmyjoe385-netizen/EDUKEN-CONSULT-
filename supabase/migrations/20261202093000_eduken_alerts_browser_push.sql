-- EDUKEN ALERTS: optional browser push subscriptions and per-post delivery controls.
-- Browser push is never enabled by default; students must explicitly grant permission.

alter table public.opportunities
  add column if not exists notify_browser_push boolean not null default false;
alter table public.admissions
  add column if not exists notify_browser_push boolean not null default false;
alter table public.updates
  add column if not exists notify_browser_push boolean not null default false;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from public, anon, authenticated;
grant all on table public.push_subscriptions to service_role;

comment on column public.opportunities.notify_browser_push is
  'Send optional browser push for this published opportunity; requires student browser permission.';
comment on column public.admissions.notify_browser_push is
  'Send optional browser push for this published admission update; requires student browser permission.';
comment on column public.updates.notify_browser_push is
  'Send optional browser push for this published update; requires student browser permission.';
