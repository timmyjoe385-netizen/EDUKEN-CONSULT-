create table if not exists public.ebook_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (length(btrim(title)) between 3 and 180),
  description text not null default '',
  subject text not null check (subject in ('Mathematics','Biology','Chemistry','Physics','Government','Economics','Literature in English','Use of English','CRS & Other Subjects')),
  question_count integer not null check (question_count >= 500),
  price_ngn numeric(12,2) not null check (price_ngn >= 0),
  previous_price_ngn numeric(12,2) check (previous_price_ngn is null or previous_price_ngn > price_ngn),
  storage_path text not null unique,
  cover_path text,
  is_published boolean not null default false,
  licence_confirmed boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ebook_products_public_subject_idx on public.ebook_products (subject, created_at desc) where is_published = true;
create table if not exists public.academy_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('free','premium')),
  status text not null check (status in ('trialing','active','expired','cancelled')),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  source_payment_id uuid references public.payments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);
create table if not exists public.academy_membership_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  membership_id uuid not null references public.academy_memberships(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  period_type text not null check (period_type in ('trial','paid')),
  status text not null check (status in ('active','expired','revoked')),
  payment_id uuid references public.payments(id) on delete set null,
  created_at timestamptz not null default now(),
  check (period_end > period_start),
  unique (user_id, period_start, period_end)
);
create index if not exists academy_membership_periods_current_idx on public.academy_membership_periods (user_id, period_end desc);
create table if not exists public.ebook_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ebook_id uuid not null references public.ebook_products(id) on delete restrict,
  payment_id uuid references public.payments(id) on delete set null,
  payment_reference text unique,
  amount_ngn numeric(12,2) not null check (amount_ngn >= 0),
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  purchased_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, ebook_id, payment_id)
);
create index if not exists ebook_purchases_user_idx on public.ebook_purchases (user_id, created_at desc);
create table if not exists public.premium_ebook_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ebook_id uuid not null references public.ebook_products(id) on delete restrict,
  membership_period_id uuid not null references public.academy_membership_periods(id) on delete restrict,
  claimed_at timestamptz not null default now(),
  unique (user_id, membership_period_id)
);
create index if not exists premium_ebook_claims_user_idx on public.premium_ebook_claims (user_id, claimed_at desc);
alter table public.ebook_products enable row level security;
alter table public.academy_memberships enable row level security;
alter table public.academy_membership_periods enable row level security;
alter table public.ebook_purchases enable row level security;
alter table public.premium_ebook_claims enable row level security;
drop policy if exists "Published ebooks are visible to everyone" on public.ebook_products;
create policy "Published ebooks are visible to everyone" on public.ebook_products for select to anon, authenticated using (is_published = true);
drop policy if exists "Students read their own Academy membership" on public.academy_memberships;
create policy "Students read their own Academy membership" on public.academy_memberships for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Students read their own membership periods" on public.academy_membership_periods;
create policy "Students read their own membership periods" on public.academy_membership_periods for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Students read their own ebook purchases" on public.ebook_purchases;
create policy "Students read their own ebook purchases" on public.ebook_purchases for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Students read their own Premium ebook claims" on public.premium_ebook_claims;
create policy "Students read their own Premium ebook claims" on public.premium_ebook_claims for select to authenticated using ((select auth.uid()) = user_id);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eduken-ebooks', 'eduken-ebooks', false, 20971520, array['application/pdf']::text[])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = array['application/pdf']::text[];
