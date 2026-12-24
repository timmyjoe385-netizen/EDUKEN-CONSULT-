-- EDUKEN Academy Flutterwave checkout settlement. Preview branch only until explicitly approved.
-- Extend the existing payment ledger without changing any existing payment rows.

alter table public.payments
  drop constraint if exists payments_payment_type_check;
alter table public.payments
  add constraint payments_payment_type_check
  check (payment_type in ('service', 'wallet_deposit', 'wallet_service', 'academy_ebook_purchase', 'academy_membership'));

create unique index if not exists academy_membership_periods_payment_id_unique
  on public.academy_membership_periods (payment_id)
  where payment_id is not null;

create or replace function public.settle_academy_payment(p_payment_id uuid, p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_payment public.payments%rowtype;
  v_membership public.academy_memberships%rowtype;
  v_period public.academy_membership_periods%rowtype;
  v_start timestamptz;
  v_end timestamptz;
begin
  select * into v_payment
  from public.payments
  where id = p_payment_id
    and payment_reference = p_reference
    and payment_provider = 'flutterwave'
  for update;

  if not found or v_payment.user_id is null
     or v_payment.payment_type not in ('academy_ebook_purchase', 'academy_membership') then
    raise exception 'ACADEMY_PAYMENT_INVALID';
  end if;

  if v_payment.payment_type = 'academy_ebook_purchase' then
    update public.ebook_purchases
      set status = 'paid', purchased_at = coalesce(purchased_at, now())
      where payment_id = v_payment.id
        and payment_reference = p_reference
        and user_id = v_payment.user_id;
    if not found then
      raise exception 'ACADEMY_EBOOK_PURCHASE_NOT_FOUND';
    end if;
    update public.payments set status = 'Paid', paid_at = coalesce(paid_at, now())
      where id = v_payment.id and status <> 'Paid';
    return jsonb_build_object('type', 'ebook_purchase', 'paid', true);
  end if;

  select * into v_period
    from public.academy_membership_periods
    where payment_id = v_payment.id
    limit 1;
  if found then
    update public.payments set status = 'Paid', paid_at = coalesce(paid_at, now())
      where id = v_payment.id and status <> 'Paid';
    return jsonb_build_object('type', 'membership', 'paid', true, 'period_id', v_period.id,
      'period_start', v_period.period_start, 'period_end', v_period.period_end);
  end if;

  select * into v_membership
    from public.academy_memberships
    where user_id = v_payment.user_id
    for update;

  v_start := greatest(now(), coalesce(v_membership.current_period_end, now()));
  v_end := v_start + interval '30 days';

  if not found then
    insert into public.academy_memberships (
      user_id, plan, status, current_period_start, current_period_end, created_at, updated_at
    ) values (
      v_payment.user_id, 'premium', 'active', v_start, v_end, now(), now()
    ) returning * into v_membership;
  else
    update public.academy_memberships
      set plan = 'premium', status = 'active',
          current_period_start = v_start, current_period_end = v_end, updated_at = now()
      where id = v_membership.id
      returning * into v_membership;
  end if;

  insert into public.academy_membership_periods (
    user_id, membership_id, period_start, period_end, period_type, status, payment_id
  ) values (
    v_payment.user_id, v_membership.id, v_start, v_end, 'paid', 'active', v_payment.id
  ) returning * into v_period;

  update public.payments set status = 'Paid', paid_at = coalesce(paid_at, now())
    where id = v_payment.id and status <> 'Paid';

  return jsonb_build_object('type', 'membership', 'paid', true, 'period_id', v_period.id,
    'period_start', v_period.period_start, 'period_end', v_period.period_end);
end;
$fn$;

revoke all on function public.settle_academy_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.settle_academy_payment(uuid, text) to service_role;
