-- Keep Darasimi's certificate identifier aligned with her honorary third-place label.
do $$
declare
  updated_count integer;
begin
  update public.cbt_weekly_awards
  set certificate_id = 'EDUKEN-CBT-2026-20261205-3'
  where id = 'e1ce5752-7084-42f4-aae5-a417464b3aec'
    and username_snapshot = 'Sobiyedarasimijustus'
    and certificate_name_snapshot = 'Darasimi sobiye'
    and award_rank = 3
    and recognition_label = 'HONORARY 3RD PLACE — SPECIAL RECOGNITION'
    and week_start = date '2026-12-05'
    and week_end = date '2026-12-11'
    and score = 48
    and total = 180
    and status = 'approved'
    and certificate_id = 'EDUKEN-CBT-2026-20261205-2';

  get diagnostics updated_count = row_count;
  if updated_count <> 1 then
    raise exception 'Expected to update exactly one honorary certificate ID; updated %.', updated_count;
  end if;
end;
$$;
