-- Qualify payment columns because RETURNS TABLE output names are also PL/pgSQL
-- variables and otherwise make the balance aggregate ambiguous.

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

  if p_amount is null or p_amount <= 0 or p_method is null
    or p_method not in ('cash', 'bank_transfer', 'card_terminal') then
    raise exception using errcode = '22023', message = 'invalid_manual_payment';
  end if;

  select r.* into v_reservation
  from public.reservations r
  where r.id = p_reservation_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'reservation_not_found';
  end if;

  if v_reservation.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'reservation_cancelled';
  end if;

  select coalesce(sum(
    case when p.direction = 'refund' then -p.amount else p.amount end
  ), 0)
  into v_paid
  from public.payments p
  where p.reservation_id = v_reservation.id
    and p.status = 'completed';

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
