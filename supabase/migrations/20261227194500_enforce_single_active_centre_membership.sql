create unique index if not exists eduken_centre_one_active_membership_per_student
on public.eduken_centre_memberships(user_id)
where left_at is null;