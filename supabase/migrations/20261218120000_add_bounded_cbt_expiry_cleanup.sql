-- Bounded cleanup for expired CBT sessions. This function never deletes rows,
-- changes submitted attempts, or touches scores/answers.
create or replace function public.expire_cbt_attempt_sessions(p_batch_size integer default 500)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired integer := 0;
begin
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 1000 then
    raise exception 'Batch size must be between 1 and 1000';
  end if;

  with expired_batch as (
    select s.id
    from public.cbt_attempt_sessions as s
    where s.status = 'active'
      and s.expires_at <= now()
    order by s.expires_at asc, s.id asc
    limit p_batch_size
    for update skip locked
  )
  update public.cbt_attempt_sessions as s
  set status = 'expired'
  from expired_batch as b
  where s.id = b.id
    and s.status = 'active'
    and s.expires_at <= now();

  get diagnostics v_expired = row_count;
  return v_expired;
end;
$$;

revoke all on function public.expire_cbt_attempt_sessions(integer) from public, anon, authenticated;
grant execute on function public.expire_cbt_attempt_sessions(integer) to service_role;
