-- EDUKEN Academy Premium plans, three-day trial and verified preview settlement.
-- Apply only to the isolated EDUKEN preview project until a separate production release is approved.

alter table public.payments
  drop constraint if exists payments_payment_type_check;
alter table public.payments
  add constraint payments_payment_type_check
  check (payment_type in ('service', 'wallet_deposit', 'wallet_service', 'academy_ebook_purchase', 'academy_membership'));

create unique index if not exists academy_membership_periods_payment_id_unique
  on public.academy_membership_periods (payment_id)
  where payment_id is not null;

-- The selected term is persisted server-side before checkout. The client never
-- supplies a price to the settlement function.
create table if not exists public.academy_membership_payment_terms (
  payment_id uuid primary key references public.payments(id) on delete cascade,
  duration_months integer not null check (duration_months in (1, 3, 6, 12)),
  created_at timestamptz not null default now()
);
alter table public.academy_membership_payment_terms enable row level security;
revoke all on table public.academy_membership_payment_terms from public, anon, authenticated;
grant all on table public.academy_membership_payment_terms to service_role;

-- Restrict all Academy data tables to the operations actually needed by the UI.
-- Public users may only read published catalogue rows; students may only read
-- their own membership/library records. All mutations remain server-side.
alter table public.ebook_products enable row level security;
alter table public.academy_memberships enable row level security;
alter table public.academy_membership_periods enable row level security;
alter table public.ebook_purchases enable row level security;
alter table public.premium_ebook_claims enable row level security;

revoke all on table public.ebook_products, public.academy_memberships,
  public.academy_membership_periods, public.ebook_purchases,
  public.premium_ebook_claims from public, anon, authenticated;
grant select on table public.ebook_products to anon, authenticated;
grant select on table public.academy_memberships, public.academy_membership_periods,
  public.ebook_purchases, public.premium_ebook_claims to authenticated;
grant all on table public.ebook_products, public.academy_memberships,
  public.academy_membership_periods, public.ebook_purchases,
  public.premium_ebook_claims to service_role;

create or replace function public.claim_academy_trial(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_membership public.academy_memberships%rowtype;
  v_period public.academy_membership_periods%rowtype;
  v_start timestamptz := pg_catalog.now();
  v_end timestamptz := pg_catalog.now() + interval '3 days';
begin
  if p_user_id is null then
    raise exception 'ACADEMY_TRIAL_USER_REQUIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));

  select * into v_membership
    from public.academy_memberships
    where user_id = p_user_id
    for update;

  if found then
    if v_membership.trial_started_at is not null then
      raise exception 'ACADEMY_TRIAL_ALREADY_CLAIMED';
    end if;
    if v_membership.plan = 'premium'
       and v_membership.status = 'active'
       and v_membership.current_period_end > v_start then
      raise exception 'ACADEMY_PREMIUM_ALREADY_ACTIVE';
    end if;

    update public.academy_memberships
      set plan = 'premium',
          status = 'trialing',
          trial_started_at = v_start,
          trial_ends_at = v_end,
          current_period_start = v_start,
          current_period_end = v_end,
          updated_at = v_start
      where id = v_membership.id
      returning * into v_membership;
  else
    insert into public.academy_memberships (
      user_id, plan, status, trial_started_at, trial_ends_at,
      current_period_start, current_period_end, created_at, updated_at
    ) values (
      p_user_id, 'premium', 'trialing', v_start, v_end,
      v_start, v_end, v_start, v_start
    ) returning * into v_membership;
  end if;

  insert into public.academy_membership_periods (
    user_id, membership_id, period_start, period_end, period_type, status
  ) values (
    p_user_id, v_membership.id, v_start, v_end, 'trial', 'active'
  ) returning * into v_period;

  return jsonb_build_object(
    'membership', pg_catalog.to_jsonb(v_membership),
    'active_period', pg_catalog.to_jsonb(v_period)
  );
end;
$fn$;

revoke all on function public.claim_academy_trial(uuid) from public, anon, authenticated;
grant execute on function public.claim_academy_trial(uuid) to service_role;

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
  v_months integer;
  v_expected_amount numeric(12,2);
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
      set status = 'paid', purchased_at = coalesce(purchased_at, pg_catalog.now())
      where payment_id = v_payment.id
        and payment_reference = p_reference
        and user_id = v_payment.user_id;
    if not found then
      raise exception 'ACADEMY_EBOOK_PURCHASE_NOT_FOUND';
    end if;
    update public.payments set status = 'Paid', paid_at = coalesce(paid_at, pg_catalog.now())
      where id = v_payment.id and status <> 'Paid';
    return pg_catalog.jsonb_build_object('type', 'ebook_purchase', 'paid', true);
  end if;

  select * into v_period
    from public.academy_membership_periods
    where payment_id = v_payment.id
    limit 1;
  if found then
    update public.payments set status = 'Paid', paid_at = coalesce(paid_at, pg_catalog.now())
      where id = v_payment.id and status <> 'Paid';
    return pg_catalog.jsonb_build_object('type', 'membership', 'paid', true, 'period_id', v_period.id,
      'period_start', v_period.period_start, 'period_end', v_period.period_end);
  end if;

  select duration_months into v_months
    from public.academy_membership_payment_terms
    where payment_id = v_payment.id
    for update;
  if not found then
    raise exception 'ACADEMY_MEMBERSHIP_TERM_NOT_FOUND';
  end if;

  v_expected_amount := case v_months
    when 1 then 1000
    when 3 then 2500
    when 6 then 4500
    when 12 then 7500
    else null
  end;
  if v_expected_amount is null or v_payment.amount <> v_expected_amount then
    raise exception 'ACADEMY_MEMBERSHIP_PRICE_MISMATCH';
  end if;

  select * into v_membership
    from public.academy_memberships
    where user_id = v_payment.user_id
    for update;

  v_start := greatest(pg_catalog.now(), coalesce(v_membership.current_period_end, pg_catalog.now()));
  v_end := v_start + pg_catalog.make_interval(months => v_months);

  if not found then
    insert into public.academy_memberships (
      user_id, plan, status, current_period_start, current_period_end, created_at, updated_at
    ) values (
      v_payment.user_id, 'premium', 'active', v_start, v_end, pg_catalog.now(), pg_catalog.now()
    ) returning * into v_membership;
  else
    update public.academy_memberships
      set plan = 'premium', status = 'active',
          current_period_start = v_start, current_period_end = v_end, updated_at = pg_catalog.now()
      where id = v_membership.id
      returning * into v_membership;
  end if;

  insert into public.academy_membership_periods (
    user_id, membership_id, period_start, period_end, period_type, status, payment_id
  ) values (
    v_payment.user_id, v_membership.id, v_start, v_end, 'paid', 'active', v_payment.id
  ) returning * into v_period;

  update public.payments set status = 'Paid', paid_at = coalesce(paid_at, pg_catalog.now())
    where id = v_payment.id and status <> 'Paid';

  return pg_catalog.jsonb_build_object('type', 'membership', 'paid', true, 'duration_months', v_months,
    'period_id', v_period.id, 'period_start', v_period.period_start, 'period_end', v_period.period_end);
end;
$fn$;

revoke all on function public.settle_academy_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.settle_academy_payment(uuid, text) to service_role;
