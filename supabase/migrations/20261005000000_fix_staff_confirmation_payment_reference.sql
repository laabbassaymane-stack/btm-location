-- Qualify payments columns: reservation_id is also an output parameter of
-- staff_update_reservation. Keep advance checks and partner rules unchanged.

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

    if v_reservation.partner_operation_id is null then
    if not exists (
      select 1 from public.vehicles
      where id = v_reservation.vehicle_id
        and status = 'active'::public.vehicle_status
    ) then
      raise exception using errcode = 'P0001', message = 'vehicle_unavailable';
    end if;

    if exists (
      select 1 from public.reservations r
      where r.fleet_vehicle_id = v_reservation.vehicle_id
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

    end if; -- Partner assignment already protects the external vehicle.
    v_checkout_method := v_reservation.pricing_snapshot ->> 'checkoutMethod';
    if p_status = 'confirmed' and v_checkout_method <> 'pay_later' then
      select coalesce(sum(
        case when p.direction = 'refund' then -p.amount else p.amount end
      ), 0)
      into v_paid
      from public.payments p
      where p.reservation_id = v_reservation.id
        and p.status = 'completed';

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


