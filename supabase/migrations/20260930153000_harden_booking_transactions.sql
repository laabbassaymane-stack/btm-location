-- Harden the booking boundary after the public checkout integration.
-- Applied migrations remain immutable; all policy and transaction changes live here.

alter table public.reservations
  add column checkout_payment_key uuid not null default gen_random_uuid();

create unique index reservations_checkout_payment_key_key
  on public.reservations (checkout_payment_key);

-- A checkout may be retried, but it may produce only one completed online charge.
create unique index payments_one_completed_online_charge_per_reservation
  on public.payments (reservation_id)
  where direction = 'payment'::public.payment_direction
    and method = 'online'::public.payment_method
    and status = 'completed'::public.payment_status;

-- Staff can read operational data, but sensitive writes must go through the
-- security-definer functions below (or server-only service-role routes).
drop policy if exists "staff can manage reservations" on public.reservations;
drop policy if exists "staff can manage payments" on public.payments;
drop policy if exists "staff can manage reservation holds" on public.reservation_holds;

create policy "staff can view reservations"
on public.reservations for select to authenticated
using (public.is_active_staff());

create policy "staff can view payments"
on public.payments for select to authenticated
using (public.is_active_staff());

create policy "staff can view reservation holds"
on public.reservation_holds for select to authenticated
using (public.is_active_staff());

revoke insert, update, delete on public.reservations from authenticated;
revoke insert, update, delete on public.payments from authenticated;
revoke insert, update, delete on public.reservation_holds from authenticated;

create or replace function public.staff_update_reservation(
  p_reservation_id uuid,
  p_status public.reservation_status,
  p_internal_notes text
)
returns table (reservation_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.reservations%rowtype;
  v_checkout_method text;
  v_paid numeric(12, 2);
begin
  if not public.is_active_staff() then
    raise exception using errcode = '42501', message = 'staff_required';
  end if;

  if p_internal_notes is not null and length(p_internal_notes) > 2000 then
    raise exception using errcode = '22023', message = 'notes_too_long';
  end if;

  select * into v_reservation
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'reservation_not_found';
  end if;

  if p_status is null then
    p_status := v_reservation.status;
  end if;

  if not (
    (v_reservation.status = 'pending' and p_status in ('pending', 'confirmed', 'cancelled')) or
    (v_reservation.status = 'confirmed' and p_status in ('confirmed', 'in_progress', 'cancelled')) or
    (v_reservation.status = 'in_progress' and p_status in ('in_progress', 'completed')) or
    (v_reservation.status = 'completed' and p_status = 'completed') or
    (v_reservation.status = 'cancelled' and p_status = 'cancelled')
  ) then
    raise exception using errcode = 'P0001', message = 'invalid_status_transition';
  end if;

  if p_status in ('confirmed', 'in_progress') and p_status <> v_reservation.status then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(v_reservation.vehicle_id::text, 0)
    );

    if not exists (
      select 1 from public.vehicles
      where id = v_reservation.vehicle_id
        and status = 'active'::public.vehicle_status
    ) then
      raise exception using errcode = 'P0001', message = 'vehicle_unavailable';
    end if;

    if exists (
      select 1 from public.reservations r
      where r.vehicle_id = v_reservation.vehicle_id
        and r.id <> v_reservation.id
        and r.status in ('confirmed', 'in_progress')
        and r.pickup_at < v_reservation.return_at
        and r.return_at > v_reservation.pickup_at
    ) or exists (
      select 1 from public.vehicle_blocks b
      where b.vehicle_id = v_reservation.vehicle_id
        and b.starts_at < v_reservation.return_at
        and b.ends_at > v_reservation.pickup_at
    ) or exists (
      select 1 from public.reservation_holds h
      where h.vehicle_id = v_reservation.vehicle_id
        and h.reservation_id <> v_reservation.id
        and h.released_at is null
        and h.expires_at > now()
        and h.starts_at < v_reservation.return_at
        and h.ends_at > v_reservation.pickup_at
    ) then
      raise exception using errcode = 'P0001', message = 'vehicle_unavailable';
    end if;

    v_checkout_method := v_reservation.pricing_snapshot ->> 'checkoutMethod';
    if p_status = 'confirmed' and v_checkout_method <> 'pay_later' then
      select coalesce(sum(
        case when direction = 'refund' then -amount else amount end
      ), 0)
      into v_paid
      from public.payments
      where reservation_id = v_reservation.id
        and status = 'completed';

      if v_paid < v_reservation.required_advance then
        raise exception using errcode = 'P0001', message = 'advance_required';
      end if;
    end if;
  end if;

  update public.reservations
  set status = p_status,
      internal_notes = case
        when p_internal_notes is null then internal_notes
        else nullif(btrim(p_internal_notes), '')
      end,
      updated_by = auth.uid(),
      confirmed_at = case
        when p_status = 'confirmed' then coalesce(confirmed_at, now())
        else confirmed_at
      end,
      cancelled_at = case
        when p_status = 'cancelled' then coalesce(cancelled_at, now())
        else cancelled_at
      end
  where id = v_reservation.id;

  return query select v_reservation.id;
end;
$$;

revoke all on function public.staff_update_reservation(uuid, public.reservation_status, text) from public;
grant execute on function public.staff_update_reservation(uuid, public.reservation_status, text) to authenticated;

create or replace function public.record_manual_payment(
  p_reservation_id uuid,
  p_amount numeric,
  p_method public.payment_method
)
returns table (
  payment_id uuid,
  booking_reference text,
  amount numeric,
  received_at timestamptz,
  method public.payment_method
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.reservations%rowtype;
  v_paid numeric(12, 2);
  v_payment public.payments%rowtype;
begin
  if not public.is_active_staff() then
    raise exception using errcode = '42501', message = 'staff_required';
  end if;

  if p_amount is null or p_amount <= 0 or p_method not in ('cash', 'bank_transfer', 'card_terminal') then
    raise exception using errcode = '22023', message = 'invalid_manual_payment';
  end if;

  select * into v_reservation
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'reservation_not_found';
  end if;

  if v_reservation.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'reservation_cancelled';
  end if;

  select coalesce(sum(case when direction = 'refund' then -amount else amount end), 0)
  into v_paid
  from public.payments
  where reservation_id = v_reservation.id
    and status = 'completed';

  if p_amount > greatest(v_reservation.total_amount - v_paid, 0) then
    raise exception using errcode = 'P0001', message = 'payment_exceeds_balance';
  end if;

  insert into public.payments (
    reservation_id, direction, status, method, amount, recorded_by, completed_at
  ) values (
    v_reservation.id, 'payment', 'completed', p_method, p_amount, auth.uid(), now()
  ) returning * into v_payment;

  return query select v_payment.id, v_reservation.booking_reference,
    v_payment.amount, v_payment.received_at, v_payment.method;
end;
$$;

revoke all on function public.record_manual_payment(uuid, numeric, public.payment_method) from public;
grant execute on function public.record_manual_payment(uuid, numeric, public.payment_method) to authenticated;

create or replace function public.finalize_demo_payment(
  p_reservation_id uuid,
  p_public_token uuid,
  p_outcome text,
  p_idempotency_key text
)
returns table (
  payment_status text,
  paid_amount numeric,
  booking_reference text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.reservations%rowtype;
  v_payment_id uuid;
  v_payment_status public.payment_status;
  v_persistent_key text;
begin
  if p_outcome not in ('success', 'refused', 'cancelled', 'pending') then
    raise exception using errcode = '22023', message = 'invalid_demo_outcome';
  end if;

  select * into v_reservation
  from public.reservations
  where id = p_reservation_id and public_token = p_public_token
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'reservation_not_found';
  end if;

  v_persistent_key := v_reservation.checkout_payment_key::text;
  if p_idempotency_key <> v_persistent_key then
    raise exception using errcode = 'P0001', message = 'invalid_payment_attempt';
  end if;

  select id, status into v_payment_id, v_payment_status
  from public.payments
  where reservation_id = v_reservation.id
    and direction = 'payment'
    and method = 'online'
    and status = 'completed'
  limit 1;

  if found then
    return query select 'success', v_reservation.required_advance,
      v_reservation.booking_reference;
    return;
  end if;

  if v_reservation.status <> 'pending'::public.reservation_status then
    raise exception using errcode = 'P0001', message = 'reservation_not_payable';
  end if;

  if v_reservation.hold_expires_at is null or v_reservation.hold_expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'reservation_hold_expired';
  end if;

  v_payment_status := case p_outcome
    when 'success' then 'completed'::public.payment_status
    when 'pending' then 'pending'::public.payment_status
    when 'cancelled' then 'cancelled'::public.payment_status
    else 'failed'::public.payment_status
  end;

  insert into public.payments (
    reservation_id, direction, status, method, amount,
    external_reference, provider, provider_status, idempotency_key,
    checkout_expires_at, completed_at, metadata
  ) values (
    v_reservation.id, 'payment', v_payment_status, 'online',
    v_reservation.required_advance, 'DEMO-' || v_persistent_key,
    'demo', p_outcome, v_persistent_key, v_reservation.hold_expires_at,
    case when p_outcome = 'success' then now() else null end,
    jsonb_build_object('simulated', true)
  )
  on conflict (idempotency_key) where idempotency_key is not null do update
  set status = excluded.status,
      provider_status = excluded.provider_status,
      completed_at = excluded.completed_at,
      updated_at = now()
  returning id, status into v_payment_id, v_payment_status;

  insert into public.payment_events (
    payment_id, provider, provider_event_id, event_type,
    processing_status, payload, processed_at
  ) values (
    v_payment_id, 'demo', v_persistent_key || '-' || p_outcome,
    'demo_payment', 'processed', jsonb_build_object('outcome', p_outcome), now()
  ) on conflict (provider, provider_event_id) do nothing;

  if v_payment_status = 'completed' then
    update public.reservations
    set hold_expires_at = now() + interval '24 hours'
    where id = v_reservation.id;

    update public.reservation_holds
    set expires_at = now() + interval '24 hours'
    where reservation_id = v_reservation.id and released_at is null;
  end if;

  return query select
    case v_payment_status when 'completed' then 'success'
      when 'failed' then 'refused' else v_payment_status::text end,
    case when v_payment_status = 'completed' then v_reservation.required_advance else 0 end,
    v_reservation.booking_reference;
end;
$$;

revoke all on function public.finalize_demo_payment(uuid, uuid, text, text) from public;
grant execute on function public.finalize_demo_payment(uuid, uuid, text, text) to service_role;
