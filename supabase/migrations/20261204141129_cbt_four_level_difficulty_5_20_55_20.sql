-- Add the fourth EDUKEN CBT difficulty without rewriting or deleting existing questions.
-- Existing easy/medium/hard records and their publication states remain unchanged.
do $$
declare
  constraint_row record;
begin
  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.cbt_questions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%difficulty%'
  loop
    execute format('alter table public.cbt_questions drop constraint %I', constraint_row.conname);
  end loop;
end $$;

alter table public.cbt_questions
  add constraint cbt_questions_difficulty_check
  check (difficulty in ('easy', 'medium', 'hard', 'very_hard'));
