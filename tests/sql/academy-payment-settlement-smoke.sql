-- Preview-only Academy payment settlement integration test.
-- Executed only against the disposable PostgreSQL fixture in GitHub Actions.

insert into auth.users (id, email)
values
  ('66666666-6666-4666-8666-666666666666', 'academy-student@example.test'),
  ('77777777-7777-4777-8777-777777777777', 'academy-trial-student@example.test')
on conflict (id) do nothing;

insert into public.ebook_products (
  id, slug, title, description, subject, question_count, price_ngn,
  storage_path, is_published, licence_confirmed
) values (
  '33333333-3333-4333-8333-333333333333',
  'academy-settlement-fixture',
  'Academy Settlement Fixture',
  'Disposable SQL integration fixture.',
  'Government', 500, 1500,
  'catalog/fixture/academy-settlement-fixture.pdf', true, true
);

insert into public.payments (
  id, user_id, amount, currency, status, payment_reference,
  payment_type, payment_provider, idempotency_key
) values (
  '44444444-4444-4444-8444-444444444444',
  '66666666-6666-4666-8666-666666666666',
  1500, 'NGN', 'Pending', 'EDK-PAY-1234567890ABCDEF12',
  'academy_ebook_purchase', 'flutterwave', 'academy:ebook:fixture'
);

insert into public.ebook_purchases (
  user_id, ebook_id, payment_id, payment_reference, amount_ngn, status
) values (
  '66666666-6666-4666-8666-666666666666',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  'EDK-PAY-1234567890ABCDEF12', 1500, 'pending'
);

select public.settle_academy_payment('44444444-4444-4444-8444-444444444444', 'EDK-PAY-1234567890ABCDEF12');
select public.settle_academy_payment('44444444-4444-4444-8444-444444444444', 'EDK-PAY-1234567890ABCDEF12');

do $$
begin
  if (select status from public.payments where id = '44444444-4444-4444-8444-444444444444') <> 'Paid' then
    raise exception 'Academy ebook payment did not settle';
  end if;
  if (select status from public.ebook_purchases where payment_id = '44444444-4444-4444-8444-444444444444') <> 'paid' then
    raise exception 'Academy ebook purchase did not unlock';
  end if;
  if (select count(*) from public.ebook_purchases where payment_id = '44444444-4444-4444-8444-444444444444') <> 1 then
    raise exception 'Duplicate ebook purchase was created';
  end if;
end
$$;

-- Exercise every approved Premium term. Prices and durations are validated
-- again inside the settlement function, not trusted from the browser.
insert into public.payments (
  id, user_id, amount, currency, status, payment_reference,
  payment_type, payment_provider, idempotency_key
) values
  ('55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', 1000, 'NGN', 'Pending', 'EDK-PAY-2234567890ABCDEF12', 'academy_membership', 'flutterwave', 'academy:premium:1:fixture'),
  ('55555555-5555-4555-8555-555555555556', '66666666-6666-4666-8666-666666666666', 2500, 'NGN', 'Pending', 'EDK-PAY-3234567890ABCDEF12', 'academy_membership', 'flutterwave', 'academy:premium:3:fixture'),
  ('55555555-5555-4555-8555-555555555557', '66666666-6666-4666-8666-666666666666', 4500, 'NGN', 'Pending', 'EDK-PAY-4234567890ABCDEF12', 'academy_membership', 'flutterwave', 'academy:premium:6:fixture'),
  ('55555555-5555-4555-8555-555555555558', '66666666-6666-4666-8666-666666666666', 7500, 'NGN', 'Pending', 'EDK-PAY-5234567890ABCDEF12', 'academy_membership', 'flutterwave', 'academy:premium:12:fixture');

insert into public.academy_membership_payment_terms (payment_id, duration_months)
values
  ('55555555-5555-4555-8555-555555555555', 1),
  ('55555555-5555-4555-8555-555555555556', 3),
  ('55555555-5555-4555-8555-555555555557', 6),
  ('55555555-5555-4555-8555-555555555558', 12);

select public.settle_academy_payment('55555555-5555-4555-8555-555555555555', 'EDK-PAY-2234567890ABCDEF12');
select public.settle_academy_payment('55555555-5555-4555-8555-555555555555', 'EDK-PAY-2234567890ABCDEF12');
select public.settle_academy_payment('55555555-5555-4555-8555-555555555556', 'EDK-PAY-3234567890ABCDEF12');
select public.settle_academy_payment('55555555-5555-4555-8555-555555555557', 'EDK-PAY-4234567890ABCDEF12');
select public.settle_academy_payment('55555555-5555-4555-8555-555555555558', 'EDK-PAY-5234567890ABCDEF12');

do $$
declare
  v_membership public.academy_memberships%rowtype;
begin
  select * into v_membership from public.academy_memberships
    where user_id = '66666666-6666-4666-8666-666666666666';
  if not found or v_membership.plan <> 'premium' or v_membership.status <> 'active' then
    raise exception 'Premium membership was not activated';
  end if;
  if (select count(*) from public.academy_membership_periods
      where user_id = '66666666-6666-4666-8666-666666666666' and period_type = 'paid') <> 4 then
    raise exception 'Expected one paid period for each Premium duration';
  end if;
  if exists (
    select 1
    from public.academy_membership_periods p
    join public.academy_membership_payment_terms t on t.payment_id = p.payment_id
    where p.user_id = '66666666-6666-4666-8666-666666666666'
      and p.period_end <> p.period_start + make_interval(months => t.duration_months)
  ) then
    raise exception 'A Premium period does not match its purchased duration';
  end if;
end
$$;

-- A trial is manually claimed, lasts exactly three days, and can be claimed once.
select public.claim_academy_trial('77777777-7777-4777-8777-777777777777');

do $$
declare
  v_membership public.academy_memberships%rowtype;
begin
  select * into v_membership from public.academy_memberships
    where user_id = '77777777-7777-4777-8777-777777777777';
  if not found or v_membership.plan <> 'premium' or v_membership.status <> 'trialing' then
    raise exception 'The manually claimed Premium trial was not activated';
  end if;
  if v_membership.trial_ends_at - v_membership.trial_started_at <> interval '3 days' then
    raise exception 'The Premium trial is not exactly three days';
  end if;
  if (select count(*) from public.academy_membership_periods
      where user_id = '77777777-7777-4777-8777-777777777777' and period_type = 'trial') <> 1 then
    raise exception 'Expected exactly one trial period';
  end if;
  begin
    perform public.claim_academy_trial('77777777-7777-4777-8777-777777777777');
    raise exception 'A second trial claim unexpectedly succeeded';
  exception when others then
    if sqlerrm <> 'ACADEMY_TRIAL_ALREADY_CLAIMED' then
      raise;
    end if;
  end;
end
$$;

do $$
begin
  if has_table_privilege('anon', 'public.academy_memberships', 'select')
     or has_table_privilege('anon', 'public.academy_memberships', 'insert')
     or has_table_privilege('authenticated', 'public.academy_memberships', 'insert')
     or has_table_privilege('authenticated', 'public.academy_memberships', 'update')
     or has_table_privilege('authenticated', 'public.academy_memberships', 'delete') then
    raise exception 'Academy membership table grants are broader than intended';
  end if;
  if not has_table_privilege('authenticated', 'public.academy_memberships', 'select')
     or not has_table_privilege('anon', 'public.ebook_products', 'select') then
    raise exception 'Academy read grants are missing';
  end if;
end
$$;
