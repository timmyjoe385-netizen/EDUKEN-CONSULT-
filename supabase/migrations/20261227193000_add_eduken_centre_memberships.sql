create extension if not exists pgcrypto;

create table if not exists public.eduken_centres (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  centre_type text not null check (centre_type in ('school','tutorial_centre')),
  location text not null check (char_length(location) between 2 and 160),
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  invite_code_hash text unique,
  invite_code_last4 text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists eduken_centres_owner_idx on public.eduken_centres(owner_user_id);
create index if not exists eduken_centres_status_idx on public.eduken_centres(status);

create table if not exists public.eduken_centre_memberships (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.eduken_centres(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (centre_id, user_id)
);

create index if not exists eduken_centre_memberships_user_idx
  on public.eduken_centre_memberships(user_id) where left_at is null;
create index if not exists eduken_centre_memberships_centre_idx
  on public.eduken_centre_memberships(centre_id) where left_at is null;

alter table public.eduken_centres enable row level security;
alter table public.eduken_centre_memberships enable row level security;

revoke all on public.eduken_centres from anon, authenticated;
revoke all on public.eduken_centre_memberships from anon, authenticated;
grant all on public.eduken_centres to service_role;
grant all on public.eduken_centre_memberships to service_role;

comment on table public.eduken_centres is 'EDUKEN Academy institution applications and approved centre records; service-role API only.';
comment on table public.eduken_centre_memberships is 'Explicit student opt-in memberships for centre-scoped learning dashboards; service-role API only.';
