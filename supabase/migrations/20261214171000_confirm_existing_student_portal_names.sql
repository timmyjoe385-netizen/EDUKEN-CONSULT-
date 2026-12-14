-- A pending student_portal row exists only because the student submitted
-- their own full certificate name. Treat that submission as their confirmation.
-- Do not promote legacy_profile or admin_recovered rows: those still require review.
with confirmed_submissions as (
  update public.cbt_certificate_name_submissions
  set status = 'verified',
      reviewed_at = coalesce(reviewed_at, now())
  where status = 'pending'
    and submission_source = 'student_portal'
  returning user_id, submitted_name, reviewed_at
)
update public.cbt_student_profiles p
set certificate_name = c.submitted_name,
    certificate_name_confirmed_at = c.reviewed_at
from confirmed_submissions c
where p.user_id = c.user_id
  and p.certificate_name_confirmed_at is null;
