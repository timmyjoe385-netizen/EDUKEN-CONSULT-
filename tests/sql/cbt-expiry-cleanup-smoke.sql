\set ON_ERROR_STOP on
begin;

insert into public.cbt_attempt_sessions
  (attempt_token_hash, mode, subject, question_snapshot, answers, total, status, started_at, expires_at)
values
  (repeat('a',64), 'practice', 'Biology', '[{"id":"q1"}]'::jsonb, '{}'::jsonb, 1, 'active', now()-interval '2 hours', now()-interval '1 hour'),
  (repeat('b',64), 'practice', 'Chemistry', '[{"id":"q2"}]'::jsonb, '{}'::jsonb, 1, 'active', now()-interval '1 hour', now()+interval '1 hour');

insert into public.cbt_attempt_sessions
  (attempt_token_hash, mode, subject, question_snapshot, answers, score, total, status, started_at, expires_at, submitted_at)
values
  (repeat('c',64), 'mock', 'Use of English', '[{"id":"q3"}]'::jsonb, '{"q3":"A"}'::jsonb, 1, 1, 'submitted', now()-interval '3 hours', now()-interval '2 hours', now()-interval '2 hours');

do $$
declare
  v_count integer;
begin
  v_count := public.expire_cbt_attempt_sessions(1);
  if v_count <> 1 then raise exception 'Expected exactly one row to expire in bounded batch; got %', v_count; end if;

  if (select count(*) from public.cbt_attempt_sessions where attempt_token_hash = repeat('a',64) and status = 'expired') <> 1 then
    raise exception 'Expired active session was not marked expired';
  end if;
  if (select count(*) from public.cbt_attempt_sessions where attempt_token_hash = repeat('b',64) and status = 'active') <> 1 then
    raise exception 'Future active session was modified';
  end if;
  if (select count(*) from public.cbt_attempt_sessions where attempt_token_hash = repeat('c',64) and status = 'submitted' and score = 1 and answers = '{"q3":"A"}'::jsonb) <> 1 then
    raise exception 'Submitted attempt or its score/answers were modified';
  end if;

  v_count := public.expire_cbt_attempt_sessions(500);
  if v_count <> 0 then raise exception 'Expected no additional expired active sessions; got %', v_count; end if;

  begin
    perform public.expire_cbt_attempt_sessions(1001);
    raise exception 'Oversized batch should have been rejected';
  exception when others then
    if sqlerrm = 'Oversized batch should have been rejected' then raise; end if;
  end;
end $$;

rollback;
