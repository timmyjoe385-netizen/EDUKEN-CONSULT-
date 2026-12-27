\set ON_ERROR_STOP on

-- Disposable PostgreSQL integration fixture for the weekly recognition migration.
create schema if not exists auth;
create table auth.users (id uuid primary key);
create table public.cbt_student_profiles (
  user_id uuid primary key references auth.users(id),
  username text not null,
  certificate_name text,
  certificate_name_confirmed_at timestamptz,
  updated_at timestamptz not null default now()
);
create table public.cbt_attempts (
  user_id uuid references auth.users(id),
  mode text not null,
  total integer not null,
  score integer not null,
  duration_seconds integer,
  submitted_at timestamptz not null
);
create table public.cbt_certificate_name_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  username_snapshot text not null,
  submitted_name text not null,
  status text not null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  submission_source text
);
create table public.cbt_weekly_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  username_snapshot text not null,
  certificate_name_snapshot text not null,
  week_start date not null,
  week_end date not null,
  award_rank smallint not null,
  score integer not null,
  total integer not null,
  percentage numeric(5,2) not null,
  duration_seconds integer,
  submitted_at timestamptz not null,
  certificate_id text not null unique,
  status text not null,
  approved_by uuid,
  approved_at timestamptz,
  unique (week_start, award_rank)
);
create table public.cbt_student_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  notification_type text not null,
  title text not null,
  message text not null,
  target_path text not null,
  related_award_id uuid references public.cbt_weekly_awards(id),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index cbt_student_notifications_award_once_idx
  on public.cbt_student_notifications (related_award_id)
  where related_award_id is not null;
create table public.cbt_public_recognition_announcements (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null unique references public.cbt_weekly_awards(id),
  username_snapshot text not null,
  week_start date not null,
  week_end date not null,
  award_rank smallint not null,
  score integer not null,
  total integer not null,
  percentage numeric(5,2) not null,
  is_published boolean not null default false,
  published_at timestamptz
);

create schema cron;
create table cron.job (
  jobid bigserial primary key,
  jobname text unique,
  schedule text not null,
  command text not null,
  active boolean not null default true
);
create function cron.unschedule(bigint) returns boolean language sql as
  'delete from cron.job where jobid = $1 returning true';
create function cron.schedule(text, text, text) returns bigint
language plpgsql as $$
declare v_id bigint;
begin
  insert into cron.job(jobname, schedule, command)
  values ($1, $2, $3)
  returning jobid into v_id;
  return v_id;
end;
$$;

do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end;
$roles$;

-- Stub the existing EDUKEN ranking and award/name RPCs with their real signatures.
create function public.cbt_weekly_top_three_candidates(p_week_start date default null)
returns table (
  user_id uuid, username text, award_rank integer, score integer, total integer,
  percentage numeric, duration_seconds integer, submitted_at timestamptz,
  week_start date, week_end date
)
language sql as $$
  with eligible as (
    select a.user_id, p.username, a.score, a.total, a.duration_seconds, a.submitted_at,
      row_number() over (
        partition by a.user_id
        order by a.score::numeric / nullif(a.total,0) desc,
          a.duration_seconds asc nulls last, a.submitted_at asc
      ) as personal_best
    from public.cbt_attempts a
    join public.cbt_student_profiles p on p.user_id = a.user_id
    where a.mode = 'mock' and a.total = 180
      and a.submitted_at >= (p_week_start::timestamp at time zone 'Africa/Lagos')
      and a.submitted_at < ((p_week_start + 7)::timestamp at time zone 'Africa/Lagos')
  ), ranked as (
    select e.*,
      row_number() over (
        order by e.score::numeric / nullif(e.total,0) desc,
          e.duration_seconds asc nulls last, e.submitted_at asc, e.username asc
      ) as award_rank
    from eligible e where personal_best = 1
  )
  select r.user_id, r.username, r.award_rank::integer, r.score, r.total,
    round(r.score::numeric / nullif(r.total,0) * 100, 2),
    r.duration_seconds, r.submitted_at, p_week_start, p_week_start + 6
  from ranked r where r.award_rank <= 3
  order by r.award_rank;
$$;

create function public.verify_cbt_certificate_name_submission(p_user_id uuid, p_reviewed_by uuid)
returns table(submitted_name text, verification_status text, reviewed_at timestamptz)
language plpgsql as $$
declare v_name text; v_reviewed_at timestamptz;
begin
  update public.cbt_certificate_name_submissions
    set status='verified', reviewed_at=now(), reviewed_by=p_reviewed_by
    where user_id=p_user_id and status='pending'
    returning cbt_certificate_name_submissions.submitted_name,
      cbt_certificate_name_submissions.reviewed_at into v_name, v_reviewed_at;
  if not found then raise exception 'No active certificate-name submission was found.'; end if;
  update public.cbt_student_profiles
    set certificate_name=v_name, certificate_name_confirmed_at=v_reviewed_at
    where user_id=p_user_id;
  return query select v_name, 'verified'::text, v_reviewed_at;
end;
$$;

create function public.approve_cbt_weekly_award(
  p_user_id uuid, p_username_snapshot text, p_certificate_name_snapshot text,
  p_week_start date, p_week_end date, p_award_rank smallint, p_score integer,
  p_total integer, p_duration_seconds integer, p_submitted_at timestamptz,
  p_certificate_id text, p_approved_by uuid
) returns jsonb language plpgsql as $$
declare a public.cbt_weekly_awards%rowtype;
begin
  insert into public.cbt_weekly_awards(
    user_id,username_snapshot,certificate_name_snapshot,week_start,week_end,
    award_rank,score,total,percentage,duration_seconds,submitted_at,
    certificate_id,status,approved_by,approved_at
  ) values (
    p_user_id,p_username_snapshot,p_certificate_name_snapshot,p_week_start,p_week_end,
    p_award_rank,p_score,p_total,round(p_score::numeric/p_total*100,2),
    p_duration_seconds,p_submitted_at,p_certificate_id,'approved',p_approved_by,now()
  ) on conflict (week_start,award_rank) do nothing returning * into a;
  if not found then
    select * into a from public.cbt_weekly_awards
      where week_start=p_week_start and award_rank=p_award_rank;
    if a.user_id <> p_user_id then
      raise exception 'This weekly position has already been approved for another student.' using errcode='23505';
    end if;
  end if;
  insert into public.cbt_student_notifications(
    user_id,notification_type,title,message,target_path,related_award_id
  ) values (
    a.user_id,'weekly_award','You''ve been recognised by EDUKEN!',
    'Your weekly CBT certificate is ready.','/student-arena',a.id
  ) on conflict (related_award_id) where related_award_id is not null do nothing;
  insert into public.cbt_public_recognition_announcements(
    award_id,username_snapshot,week_start,week_end,award_rank,score,total,
    percentage,is_published,published_at
  ) values (
    a.id,a.username_snapshot,a.week_start,a.week_end,a.award_rank,a.score,
    a.total,a.percentage,true,now()
  ) on conflict (award_id) do nothing;
  return jsonb_build_object('id',a.id,'certificate_id',a.certificate_id,'status',a.status);
end;
$$;

insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003');
insert into public.cbt_student_profiles(user_id,username) values
 ('10000000-0000-4000-8000-000000000001','student_one'),
 ('10000000-0000-4000-8000-000000000002','student_two'),
 ('10000000-0000-4000-8000-000000000003','student_three');
insert into public.cbt_certificate_name_submissions(
  user_id,username_snapshot,submitted_name,status,submission_source
) values (
 '10000000-0000-4000-8000-000000000001','student_one','Ada Okafor','pending','student_portal'
), (
 '10000000-0000-4000-8000-000000000003','student_three','Grace Adeyemi','verified','admin_recovered'
);
update public.cbt_student_profiles
set certificate_name='Grace Adeyemi',
    certificate_name_confirmed_at='2026-12-16 12:00:00+00'
where user_id='10000000-0000-4000-8000-000000000003';
insert into public.cbt_attempts(user_id,mode,total,score,duration_seconds,submitted_at) values
 ('10000000-0000-4000-8000-000000000001','mock',180,160,7200,'2026-12-02 10:00:00+01'),
 ('10000000-0000-4000-8000-000000000002','mock',180,155,7300,'2026-12-09 10:00:00+01'),
 ('10000000-0000-4000-8000-000000000003','mock',180,150,7400,'2026-12-16 10:00:00+01');

\i /workspace/supabase/migrations/20261227230000_restore_fully_automated_weekly_cbt_recognition.sql

do $assert$
declare result jsonb;
begin
  result := public.process_all_cbt_weekly_recognition();
  if (select count(*) from public.cbt_weekly_awards) <> 1 then
    raise exception 'Expected exactly one award; missing-name candidate must remain on hold. Result: %', result;
  end if;
  if (select count(*) from public.cbt_student_notifications) <> 1 then
    raise exception 'Expected exactly one student notification.';
  end if;
  if (select count(*) from public.cbt_public_recognition_announcements where is_published) <> 1 then
    raise exception 'Expected exactly one public recognition announcement.';
  end if;
  if not exists (
    select 1 from public.cbt_student_profiles
    where user_id='10000000-0000-4000-8000-000000000001'
      and certificate_name='Ada Okafor'
      and certificate_name_confirmed_at is not null
  ) then raise exception 'Student-submitted certificate name was not automatically confirmed.'; end if;
  if exists (
    select 1 from public.cbt_weekly_awards
    where user_id='10000000-0000-4000-8000-000000000002'
  ) then raise exception 'A student without a submitted certificate name must not receive an award.'; end if;
  if exists (
    select 1 from public.cbt_weekly_awards
    where user_id='10000000-0000-4000-8000-000000000003'
  ) then raise exception 'An admin-recovered name must not be auto-confirmed or awarded.'; end if;
  if not exists (
    select 1 from public.cbt_certificate_name_submissions
    where user_id='10000000-0000-4000-8000-000000000003'
      and status='verified' and submission_source='admin_recovered'
  ) then raise exception 'The admin-recovered record should remain unchanged but must not qualify as student confirmation.'; end if;

  perform public.process_all_cbt_weekly_recognition();
  if (select count(*) from public.cbt_weekly_awards) <> 1
     or (select count(*) from public.cbt_student_notifications) <> 1
     or (select count(*) from public.cbt_public_recognition_announcements) <> 1 then
    raise exception 'Repeated scheduled processing created duplicate recognition records.';
  end if;
  if (select count(*) from cron.job where jobname='eduken-weekly-cbt-recognition'
       and schedule='15 1 * * *' and active) <> 1 then
    raise exception 'The daily Africa/Lagos recognition job was not scheduled exactly once.';
  end if;
end;
$assert$;

select 'weekly recognition automation smoke test passed' as result;
