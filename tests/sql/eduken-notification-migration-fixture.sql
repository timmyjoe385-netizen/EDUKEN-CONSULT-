-- Minimal content-table schema for the isolated EDUKEN notification migration test.
-- auth.users and the test account are created by wallet-migration-fixture.sql.

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text,
  deadline text,
  slug text,
  is_published boolean not null default false
);

create table public.admissions (
  id uuid primary key default gen_random_uuid(),
  title text,
  school text,
  category text,
  deadline text,
  slug text,
  is_published boolean not null default false
);

create table public.updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text,
  deadline text,
  slug text,
  content text,
  is_published boolean not null default false
);
