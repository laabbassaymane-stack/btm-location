-- Phone/walk-in creation uses server-calculated prices and a service-only RPC.
-- Never modify the previously applied public booking migrations.
alter table public.reservations
  add column staff_creation_key uuid unique,
  add column staff_creation_request jsonb;

create or replace function public.create_staff_reservation(p_actor uuid, p_request jsonb, p_quote jsonb)
returns table (id uuid, reference text, status public.reservation_status)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles%rowtype;
  v_existing public.reservations%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_customer public.customers%rowtype;
  v_created record;
  v_customer_id uuid;
  v_new_customer_id uuid;
  v_start timestamptz := (p_request->>'pickupAt')::timestamptz;
  v_end timestamptz := (p_request->>'returnAt')::timestamptz;
  v_key uuid := (p_request->>'requestKey')::uuid;
begin
  select * into v_actor from public.profiles where profiles.id = p_actor for share;
  if not found or not v_actor.is_active or v_actor.role not in ('owner','receptionist') then
    raise exception using errcode='42501', message='staff_required';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('staff-booking:' || v_key::text,0));
  select * into v_existing from public.reservations where staff_creation_key = v_key;
  if found then
    if v_existing.created_by <> p_actor or v_existing.staff_creation_request <> p_request then
      raise exception using errcode='P0001', message='request_key_reused';
    end if;
    return query select v_existing.id,v_existing.booking_reference,v_existing.status;
    return;
  end if;
  if v_key is null or v_start is null or v_end is null or v_start < now() - interval '1 minute'
    or v_end - v_start < interval '3 days' or v_end - v_start > interval '90 days'
    or p_request->>'channel' not in ('phone','in_person')
    or p_request->>'initialStatus' not in ('requested','confirmed')
    or p_quote->>'checkoutMethod' is distinct from 'pay_later' then
    raise exception using errcode='22023', message='invalid_staff_booking';
  end if;
  -- Same vehicle lock as public checkout and confirmation; no overlapping races.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request->>'vehicleId',0));
  select * into v_vehicle from public.vehicles where vehicles.id = (p_request->>'vehicleId')::uuid for share;
  if not found or v_vehicle.status <> 'active' then
    raise exception using errcode='P0001', message='vehicle_unavailable';
  end if;
  if v_vehicle.daily_rate <> (p_quote->>'dailyRateDh')::numeric
    or v_vehicle.security_deposit <> (p_quote->>'securityDepositDh')::numeric then
    raise exception using errcode='P0001', message='rate_changed';
  end if;
  v_customer_id := nullif(p_request->>'customerId','')::uuid;
  if v_customer_id is not null then
    select * into v_customer from public.customers where customers.id = v_customer_id and customers.status <> 'blocked' for share;
    if not found then raise exception using errcode='P0001', message='customer_blocked'; end if;
    if v_customer.full_name is distinct from p_request->'customer'->>'name'
      or v_customer.phone is distinct from p_request->'customer'->>'phone'
      or coalesce(v_customer.email,'') is distinct from p_request->'customer'->>'email' then
      raise exception using errcode='P0001', message='customer_changed';
    end if;
  end if;
  -- Reuse the atomic availability/hold/customer creation boundary, then complete
  -- all staff-specific changes in this same transaction (including the audit).
  select * into v_created from public.create_public_reservation(
    v_vehicle.id,v_start,v_end,p_request->>'pickupLocation',p_request->>'returnLocation',
    p_request->>'deliveryAddress',p_request->>'flightNumber','fr',p_request->>'paymentMode',
    p_request->'customer'->>'name',p_request->'customer'->>'phone',p_request->'customer'->>'email','',
    v_vehicle.daily_rate,(p_quote->>'deliveryFeeDh')::numeric,(p_quote->>'totalAmountDh')::numeric,
    (p_quote->>'requiredAdvanceDh')::numeric,p_quote->'options',p_quote,now() + interval '15 minutes'
  );
  select customer_id into v_new_customer_id from public.reservations where reservations.id=v_created.reservation_id;
  update public.reservations set
    customer_id=coalesce(v_customer_id,v_new_customer_id),
    channel=(p_request->>'channel')::public.booking_channel,
    status=case when p_request->>'initialStatus'='confirmed' then 'confirmed'::public.reservation_status else 'pending'::public.reservation_status end,
    confirmed_at=case when p_request->>'initialStatus'='confirmed' then now() else null end,
    created_by=p_actor,updated_by=p_actor,internal_notes=nullif(p_request->>'notes',''),
    discount_amount=(p_quote->>'discountDh')::numeric,hold_expires_at=null,
    staff_creation_key=v_key,staff_creation_request=p_request
  where reservations.id=v_created.reservation_id;
  if v_customer_id is not null then
    delete from public.customers where customers.id=v_new_customer_id;
  else
    update public.customers set created_by=p_actor,updated_by=p_actor where customers.id=v_new_customer_id;
  end if;
  update public.reservation_holds set released_at=now(),release_reason='staff_pay_later'
  where reservation_id=v_created.reservation_id;
  insert into public.audit_logs(table_name,record_id,action,new_data,changed_by)
  select 'reservations',r.id,'STAFF_CREATE',
    to_jsonb(r) - 'public_token' - 'checkout_payment_key' - 'staff_creation_request',p_actor
  from public.reservations r where r.id=v_created.reservation_id;
  return query select r.id,r.booking_reference,r.status from public.reservations r where r.id=v_created.reservation_id;
end;
$$;
revoke all on function public.create_staff_reservation(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.create_staff_reservation(uuid,jsonb,jsonb) to service_role;
