-- Allow the approved four-level EDUKEN difficulty blueprint.
-- Existing published questions are preserved; this only widens the accepted value set.
alter table public.cbt_questions
  drop constraint if exists cbt_questions_difficulty_check;

alter table public.cbt_questions
  add constraint cbt_questions_difficulty_check
  check (difficulty in ('easy', 'medium', 'hard', 'very_hard'));
