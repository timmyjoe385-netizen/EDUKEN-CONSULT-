-- Preview-only Academy payment settlement integration test.
-- Executed only against the disposable PostgreSQL fixture in GitHub Actions.
insert into auth.users (id, email)
values ('22222222-2222-4222-8222-222222222222', 'academy-student@example.test')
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
  '22222222-2222-4222-8222-222222222222',
  1500, 'NGN', 'Pending', 'EDK-PAY-1234567890ABCDEF12',
  'academy_ebook_purchase', 'flutterwave', 'academy:ebook-fixture'
);

insert into public.ebook_purchases (
  user_id, ebook_id, payment_id, payment_reference, amount_ngn, status
) values (
  '22222222-2222-4222-8222-222222222222',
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

insert into public.payments (
  id, user_id, amount, currency, status, payment_reference,
  payment_type, payment_provider, idempotency_key
) values (
  '55555555-5555-4555-8555-555555555555',
  '22222222-2222-4222-8222-222222222222',
  1500, 'NGN', 'Pending', 'EDK-PAY-2234567890ABCDEF12',
  'academy_membership', 'flutterwave', 'academy:membership-fixture'
);

select public.settle_academy_payment('55555555-5555-4555-8555-555555555555', 'EDK-PAY-2234567890ABCDEF12');
select public.settle_academy_payment('55555555-5555-4555-8555-555555555555', 'EDK-PAY-2234567890ABCDEF12');

do $$
declare
  v_membership public.academy_memberships%rowtype;
begin
  select * into v_membership from public.academy_memberships
    where user_id = '22222222-2222-4222-8222-222222222222';
  if not found or v_membership.plan <> 'premium' or v_membership.status <> 'active' then
    raise exception 'Premium membership was not activated';
  end if;
  if v_membership.current_period_end <= v_membership.current_period_start then
    raise exception 'Premium membership period is invalid';
  end if;
  if (select count(*) from public.academy_membership_periods where payment_id = '55555555-5555-4555-8555-555555555555') <> 1 then
    raise exception 'Duplicate Premium period was created';
  end if;
  if (select count(*) from public.academy_membership_periods where user_id = '22222222-2222-4222-8222-222222222222') <> 1 then
    raise exception 'Unexpected Premium period count';
  end if;
end
$$;
