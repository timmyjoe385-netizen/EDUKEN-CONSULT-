-- EDUKEN notification reliability: future content defaults to browser push.
-- Existing published content is deliberately left untouched to avoid surprise broadcasts.
-- Admin forms also explicitly preselect push for newly created opportunities, admissions and updates.

alter table public.opportunities
  alter column notify_browser_push set default true;

alter table public.admissions
  alter column notify_browser_push set default true;

alter table public.updates
  alter column notify_browser_push set default true;

comment on column public.opportunities.notify_browser_push is
  'Send a OneSignal browser push when this item is first published; new content defaults to enabled.';
comment on column public.admissions.notify_browser_push is
  'Send a OneSignal browser push when this item is first published; new content defaults to enabled.';
comment on column public.updates.notify_browser_push is
  'Send a OneSignal browser push when this item is first published; new content defaults to enabled.';

-- Existing published rows are intentionally unchanged.
