-- EDUKEN ALERTS: establish/extend the existing private student inbox.
-- Existing installations keep their notification rows; isolated test projects may
-- not yet have this table, so create the compatible base shape when absent.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now(),
  category text not null default 'updates',
  url text,
  source_key text
);

alter table public.notifications
  add column if not exists category text not null default 'updates',
  add column if not exists url text,
  add column if not exists source_key text;

-- Keep student notification records private; the authenticated student UI reads
-- through the authenticated Edge Function, which uses the server-side service key.
alter table public.notifications enable row level security;
revoke all on table public.notifications from public, anon, authenticated;
grant all on table public.notifications to service_role;

-- One notification per user/content item. NULL source keys preserve legacy notices.
create unique index if not exists notifications_user_source_key_unique
  on public.notifications (user_id, source_key);

create index if not exists notifications_user_unread_created_idx
  on public.notifications (user_id, read, created_at desc);

comment on column public.notifications.source_key is
  'Idempotency key for system-generated content alerts; legacy and CBT notices may remain NULL.';
comment on column public.notifications.category is
  'Student-facing notification category used by the unified EDUKEN inbox.';
comment on column public.notifications.url is
  'Same-site destination opened when a student selects the notification.';
