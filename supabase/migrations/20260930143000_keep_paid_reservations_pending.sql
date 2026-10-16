-- A successful online payment records money received, but only staff may
-- confirm the reservation after the agency's operational review.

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
    v_reservation.id, 'payment'::public.payment_direction,
    v_payment_status, 'online'::public.payment_method,
    v_reservation.required_advance,
    'DEMO-' || p_idempotency_key, 'demo', p_outcome,
    p_idempotency_key, v_reservation.hold_expires_at,
    case when p_outcome = 'success' then now() else null end,
    jsonb_build_object('simulated', true)
  )
  on conflict (idempotency_key) where idempotency_key is not null do update
    set idempotency_key = excluded.idempotency_key
  returning id, status into v_payment_id, v_payment_status;

  insert into public.payment_events (
    payment_id, provider, provider_event_id, event_type,
    processing_status, payload, processed_at
  ) values (
    v_payment_id, 'demo', p_idempotency_key, 'demo_payment',
    'processed', jsonb_build_object('outcome', p_outcome), now()
  ) on conflict (provider, provider_event_id) do nothing;

  if v_payment_status = 'completed'::public.payment_status then
    update public.reservations
    set hold_expires_at = now() + interval '24 hours'
    where id = v_reservation.id;

    update public.reservation_holds
    set expires_at = now() + interval '24 hours'
    where reservation_id = v_reservation.id
      and released_at is null;
  end if;

  return query select
    case v_payment_status
      when 'completed' then 'success'
      when 'failed' then 'refused'
      else v_payment_status::text
    end,
    case when v_payment_status = 'completed' then v_reservation.required_advance else 0 end,
    v_reservation.booking_reference;
end;
$$;

revoke all on function public.finalize_demo_payment(uuid, uuid, text, text)
from public;

grant execute on function public.finalize_demo_payment(uuid, uuid, text, text)
to service_role;
