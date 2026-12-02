-- EDUKEN ALERTS: extend the existing private inbox for idempotent content alerts.
-- This migration is additive. Existing CBT achievement notifications remain in the same table.

alter table public.notifications
  add column if not exists category text not null default 'updates',
  add column if not exists url text,
  add column if not exists source_key text;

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
