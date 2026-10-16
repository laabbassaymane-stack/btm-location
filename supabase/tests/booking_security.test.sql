begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

select has_column('public', 'reservations', 'checkout_payment_key', 'checkout retry key exists');
select has_index('public', 'payments', 'payments_one_completed_online_charge_per_reservation', 'single online charge index exists');
select is(has_table_privilege('authenticated', 'public.reservations', 'INSERT'), false, 'staff cannot insert reservations directly');
select is(has_table_privilege('authenticated', 'public.reservations', 'UPDATE'), false, 'staff cannot update reservations directly');
select is(has_table_privilege('authenticated', 'public.payments', 'INSERT'), false, 'staff cannot insert payments directly');
select is(has_table_privilege('authenticated', 'public.reservation_holds', 'UPDATE'), false, 'staff cannot update holds directly');
select is(has_table_privilege('authenticated', 'public.reservations', 'SELECT'), true, 'staff retains reservation read access');

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'contract-owner@example.invalid');
insert into public.profiles (id, full_name, role, is_active) values
  ('10000000-0000-0000-0000-000000000001', 'Contract Owner', 'owner', true);
insert into public.vehicles (
  id, slug, brand, model, registration_number, category, transmission, fuel,
  seats, daily_rate, security_deposit, status
) values (
  '20000000-0000-0000-0000-000000000001', 'contract-vehicle', 'Test', 'Vehicle',
  'TEST-CONTRACT-001', 'SUV', 'automatic', 'hybrid', 5, 100, 1000, 'active'
);
insert into public.customers (id, full_name, phone) values
  ('30000000-0000-0000-0000-000000000001', 'Contract Customer', '0600000000');

insert into public.reservations (
  id, customer_id, vehicle_id, pickup_at, return_at, pickup_location,
  return_location, status, daily_rate_locked, total_amount, required_advance,
  pricing_snapshot
) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', now() + interval '10 days',
   now() + interval '13 days', 'agency', 'agency', 'pending', 100, 300, 0,
   '{"checkoutMethod":"pay_later"}'::jsonb),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', now() + interval '10 days',
   now() + interval '13 days', 'agency', 'agency', 'pending', 100, 300, 30,
   '{"checkoutMethod":"online"}'::jsonb),
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', now() + interval '20 days',
   now() + interval '23 days', 'agency', 'agency', 'pending', 100, 100, 0,
   '{"checkoutMethod":"pay_later"}'::jsonb);

insert into public.reservation_holds (
  reservation_id, vehicle_id, starts_at, ends_at, expires_at
) values (
  '40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
  now() + interval '10 days', now() + interval '13 days', now() + interval '1 hour'
);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';

select throws_ok(
  $$insert into public.reservations default values$$,
  '42501', null, 'direct reservation writes are rejected'
);
select throws_ok(
  $$insert into public.payments default values$$,
  '42501', null, 'direct payment writes are rejected'
);
select throws_ok(
  $$select * from public.staff_update_reservation('40000000-0000-0000-0000-000000000001', 'confirmed', null)$$,
  'P0001', 'vehicle_unavailable', 'another checkout hold blocks confirmation'
);

reset role;
update public.reservation_holds
set released_at = now(), release_reason = 'test_release'
where reservation_id = '40000000-0000-0000-0000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';

select lives_ok(
  $$select * from public.staff_update_reservation('40000000-0000-0000-0000-000000000001', 'confirmed', 'verified')$$,
  'confirmation succeeds after the competing hold is released'
);
select is(
  (select status::text from public.reservations where id = '40000000-0000-0000-0000-000000000001'),
  'confirmed', 'confirmation is committed by the RPC'
);
select lives_ok(
  $$select public.collect_staff_payment('{"confirmed":true,"reservationId":"40000000-0000-0000-0000-000000000003","requestKey":"71000000-0000-4000-8000-000000000001","amountDh":60,"method":"cash"}')$$,
  'manual payment within the remaining balance succeeds'
);
select throws_ok(
  $$select public.collect_staff_payment('{"confirmed":true,"reservationId":"40000000-0000-0000-0000-000000000003","requestKey":"71000000-0000-4000-8000-000000000002","amountDh":50,"method":"cash"}')$$,
  'P0001', 'payment_exceeds_collectible_balance', 'concurrent-safe balance validation rejects overpayment'
);
select is(
  (select sum(amount)::numeric from public.payments
   where reservation_id = '40000000-0000-0000-0000-000000000003'
     and status = 'completed' and direction = 'payment'),
  60::numeric, 'only the valid manual payment is recorded'
);

reset role;
select lives_ok(
  $$insert into public.payments (reservation_id, direction, status, method, amount, idempotency_key)
    values ('40000000-0000-0000-0000-000000000002', 'payment', 'completed', 'online', 30, 'contract-online-1')$$,
  'first completed online payment succeeds'
);
select throws_ok(
  $$insert into public.payments (reservation_id, direction, status, method, amount, idempotency_key)
    values ('40000000-0000-0000-0000-000000000002', 'payment', 'completed', 'online', 30, 'contract-online-2')$$,
  '23505', null, 'a second completed online payment is rejected'
);
select is(
  (select count(*) from public.payments
   where reservation_id = '40000000-0000-0000-0000-000000000002'
     and status = 'completed' and direction = 'payment' and method = 'online'),
  1::bigint, 'exactly one completed online charge remains'
);

select * from finish();
rollback;
