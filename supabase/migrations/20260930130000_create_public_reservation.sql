create or replace function public.create_public_reservation(
  p_vehicle_id uuid,
  p_pickup_at timestamptz,
  p_return_at timestamptz,
  p_pickup_location text,
  p_return_location text,
  p_delivery_address text,
  p_flight_number text,
  p_locale text,
  p_payment_mode text,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_customer_message text,
  p_daily_rate numeric,
  p_delivery_fee numeric,
  p_total_amount numeric,
  p_required_advance numeric,
  p_selected_options jsonb,
  p_pricing_snapshot jsonb,
  p_hold_expires_at timestamptz
)
returns table (
  reservation_id uuid,
  public_token uuid,
  booking_reference text,
  hold_expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_reservation_id uuid;
  v_public_token uuid;
  v_booking_reference text;
begin
  if p_return_at <= p_pickup_at or p_hold_expires_at <= now() then
    raise exception using errcode = '22023', message = 'invalid_reservation_dates';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_vehicle_id::text, 0)
  );

  update public.reservation_holds
  set released_at = now(), release_reason = 'expired'
  where vehicle_id = p_vehicle_id
    and released_at is null
    and expires_at <= now();

  if not exists (
    select 1 from public.vehicles
    where id = p_vehicle_id
      and status = 'active'::public.vehicle_status
  ) then
    raise exception using errcode = 'P0001', message = 'vehicle_unavailable';
  end if;

  if exists (
    select 1 from public.reservations
    where vehicle_id = p_vehicle_id
      and status in (
        'confirmed'::public.reservation_status,
        'in_progress'::public.reservation_status
      )
      and pickup_at < p_return_at
      and return_at > p_pickup_at
  ) or exists (
    select 1 from public.vehicle_blocks
    where vehicle_id = p_vehicle_id
      and starts_at < p_return_at
      and ends_at > p_pickup_at
  ) or exists (
    select 1 from public.reservation_holds
    where vehicle_id = p_vehicle_id
      and released_at is null
      and expires_at > now()
      and starts_at < p_return_at
      and ends_at > p_pickup_at
  ) then
    raise exception using errcode = 'P0001', message = 'vehicle_unavailable';
  end if;

  insert into public.customers (
    full_name, phone, whatsapp_phone, email
  ) values (
    p_customer_name, p_customer_phone, p_customer_phone,
    nullif(p_customer_email, '')
  ) returning id into v_customer_id;

  insert into public.reservations (
    customer_id, vehicle_id, pickup_at, return_at,
    pickup_location, return_location, channel, status,
    daily_rate_locked, delivery_fee, discount_amount, total_amount,
    required_advance, customer_message, payment_mode, hold_expires_at,
    delivery_address, flight_number, locale,
    selected_options, pricing_snapshot
  ) values (
    v_customer_id, p_vehicle_id, p_pickup_at, p_return_at,
    p_pickup_location, p_return_location,
    'website'::public.booking_channel,
    'pending'::public.reservation_status,
    p_daily_rate, p_delivery_fee, 0, p_total_amount,
    p_required_advance, nullif(p_customer_message, ''), p_payment_mode,
    p_hold_expires_at, nullif(p_delivery_address, ''),
    nullif(p_flight_number, ''), p_locale,
    p_selected_options, p_pricing_snapshot
  )
  returning id, reservations.public_token, reservations.booking_reference
  into v_reservation_id, v_public_token, v_booking_reference;

  insert into public.reservation_holds (
    reservation_id, vehicle_id, starts_at, ends_at, expires_at
  ) values (
    v_reservation_id, p_vehicle_id, p_pickup_at, p_return_at,
    p_hold_expires_at
  );

  return query
  select v_reservation_id, v_public_token, v_booking_reference,
    p_hold_expires_at;
end;
$$;

revoke all on function public.create_public_reservation(
  uuid, timestamptz, timestamptz, text, text, text, text, text, text,
  text, text, text, text, numeric, numeric, numeric, numeric, jsonb,
  jsonb, timestamptz
) from public;

grant execute on function public.create_public_reservation(
  uuid, timestamptz, timestamptz, text, text, text, text, text, text,
  text, text, text, text, numeric, numeric, numeric, numeric, jsonb,
  jsonb, timestamptz
) to service_role;
