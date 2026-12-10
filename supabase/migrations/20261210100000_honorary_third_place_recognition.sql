-- Mark Darasimi's existing approved award as honorary 3rd-place special recognition.
-- Preserve the actual recorded competition window and score; do not represent it as
-- a qualifying result from the separate 30 Nov–6 Dec official competition week.
alter table public.cbt_weekly_awards
  add column if not exists recognition_label text;

alter table public.cbt_public_recognition_announcements
  add column if not exists recognition_label text;

do $$
declare
  target_award constant uuid := 'e1ce5752-7084-42f4-aae5-a417464b3aec';
  updated_award_count integer;
begin
  update public.cbt_weekly_awards
  set award_rank = 3,
      recognition_label = 'HONORARY 3RD PLACE — SPECIAL RECOGNITION',
      status = 'approved'
  where id = target_award
    and username_snapshot = 'Sobiyedarasimijustus'
    and certificate_name_snapshot = 'Darasimi sobiye'
    and week_start = date '2026-12-05'
    and week_end = date '2026-12-11'
    and score = 48
    and total = 180
    and status = 'approved';

  get diagnostics updated_award_count = row_count;
  if updated_award_count <> 1 then
    raise exception 'Expected to update exactly one approved Darasimi award; updated %.', updated_award_count;
  end if;

  update public.cbt_public_recognition_announcements
  set award_rank = 3,
      recognition_label = 'HONORARY 3RD PLACE — SPECIAL RECOGNITION'
  where award_id = target_award;

  if not found then
    raise exception 'Darasimi public recognition announcement was not found.';
  end if;

  update public.cbt_student_notifications
  set title = 'EDUKEN Special Recognition — Honorary 3rd Place',
      message = 'Congratulations, Darasimi! EDUKEN has recognised your 48/180 CBT result with an honorary 3rd-place award. Your honorary recognition is being added to My Achievements & Certificates. Open your EDUKEN student dashboard to view and download your certificate.'
  where related_award_id = target_award
    and notification_type = 'weekly_award';

  if not found then
    raise exception 'Darasimi recognition notification was not found.';
  end if;
end;
$$;
