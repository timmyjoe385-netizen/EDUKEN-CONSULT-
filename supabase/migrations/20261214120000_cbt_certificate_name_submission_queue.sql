-- Persist certificate-name submissions separately from verified student profiles.
-- Backfill existing names so students are not asked to submit them again.
create table if not exists public.cbt_certificate_name_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  username_snapshot text not null,
  submitted_name text not null,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewer_note text,
  created_at timestamptz not null default now()
);

create index if not exists cbt_certificate_name_submissions_user_submitted_idx
  on public.cbt_certificate_name_submissions (user_id, submitted_at desc);

create unique index if not exists cbt_certificate_name_submissions_one_active_idx
  on public.cbt_certificate_name_submissions (user_id)
  where status in ('pending', 'verified');

alter table public.cbt_certificate_name_submissions enable row level security;
revoke all on table public.cbt_certificate_name_submissions from public, anon, authenticated;
grant all on table public.cbt_certificate_name_submissions to service_role;

insert into public.cbt_certificate_name_submissions
  (user_id, username_snapshot, submitted_name, status, submitted_at, reviewed_at)
select
  p.user_id,
  p.username,
  p.certificate_name,
  case when p.certificate_name_confirmed_at is null then 'pending' else 'verified' end,
  coalesce(p.certificate_name_confirmed_at, p.updated_at, now()),
  p.certificate_name_confirmed_at
from public.cbt_student_profiles p
where nullif(btrim(p.certificate_name), '') is not null
on conflict do nothing;

create or replace function public.verify_cbt_certificate_name_submission(
  p_user_id uuid,
  p_reviewed_by uuid
)
returns table (
  submitted_name text,
  status text,
  reviewed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_status text;
  v_reviewed_at timestamptz;
begin
  select s.submitted_name, s.status, s.reviewed_at
    into v_name, v_status, v_reviewed_at
  from public.cbt_certificate_name_submissions s
  where s.user_id = p_user_id
    and s.status in ('pending', 'verified')
  order by s.submitted_at desc
  limit 1
  for update;

  if not found then
    raise exception 'No active certificate-name submission was found.';
  end if;

  if v_status = 'verified' then
    return query select v_name, v_status, v_reviewed_at;
    return;
  end if;

  update public.cbt_student_profiles
  set certificate_name = v_name,
      certificate_name_confirmed_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'The student's CBT profile could not be found.';
  end if;

  update public.cbt_certificate_name_submissions
  set status = 'verified',
      reviewed_at = now(),
      reviewed_by = p_reviewed_by
  where user_id = p_user_id
    and status = 'pending'
  returning cbt_certificate_name_submissions.reviewed_at
    into v_reviewed_at;

  return query select v_name, 'verified'::text, v_reviewed_at;
end;
$$;

revoke all on function public.verify_cbt_certificate_name_submission(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.verify_cbt_certificate_name_submission(uuid, uuid)
  to service_role;
