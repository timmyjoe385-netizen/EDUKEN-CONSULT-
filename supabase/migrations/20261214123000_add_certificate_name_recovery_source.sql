-- Track whether a name came from the student form or was recovered by an administrator.
alter table public.cbt_certificate_name_submissions
  add column if not exists submission_source text not null default 'student_portal'
  check (submission_source in ('student_portal', 'legacy_profile', 'admin_recovered'));

update public.cbt_certificate_name_submissions
set submission_source = 'legacy_profile'
where submission_source = 'student_portal'
  and id in (
    select s.id
    from public.cbt_certificate_name_submissions s
    join public.cbt_student_profiles p on p.user_id = s.user_id
    where p.certificate_name is not null
      and p.certificate_name_confirmed_at is not null
  );

drop function if exists public.submit_cbt_certificate_name(uuid, text, text);

create or replace function public.submit_cbt_certificate_name(
  p_user_id uuid,
  p_username text,
  p_submitted_name text,
  p_submission_source text default 'student_portal'
)
returns table (
  submission_id uuid,
  submitted_name text,
  status text,
  submitted_at timestamptz,
  submission_source text
)
language plpgsql
security definer
set search_path = ''
as $submit$
declare
  v_id uuid;
  v_submitted_at timestamptz;
begin
  if nullif(btrim(p_username), '') is null or nullif(btrim(p_submitted_name), '') is null then
    raise exception 'A student username and full certificate name are required.';
  end if;
  if p_submission_source not in ('student_portal', 'admin_recovered') then
    raise exception 'Invalid certificate-name submission source.';
  end if;

  insert into public.cbt_certificate_name_submissions
    (user_id, username_snapshot, submitted_name, status, submission_source)
  values
    (p_user_id, btrim(p_username), btrim(p_submitted_name), 'pending', p_submission_source)
  returning id, cbt_certificate_name_submissions.submitted_at
    into v_id, v_submitted_at;

  update public.cbt_student_profiles
  set certificate_name = btrim(p_submitted_name)
  where user_id = p_user_id
    and certificate_name_confirmed_at is null;

  if not found then
    raise exception 'The student profile is missing or the certificate name is already verified.';
  end if;

  return query select v_id, btrim(p_submitted_name), 'pending'::text, v_submitted_at, p_submission_source;
exception
  when unique_violation then
    raise exception 'A certificate-name submission is already on file for this student.'
      using errcode = '23505';
end;
$submit$;

revoke all on function public.submit_cbt_certificate_name(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_cbt_certificate_name(uuid, text, text, text)
  to service_role;
