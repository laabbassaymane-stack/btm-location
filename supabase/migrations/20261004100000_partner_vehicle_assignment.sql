-- Partner assignments preserve the booked vehicle and pricing for history.
-- Only fleet_vehicle_id occupies our fleet; partner identity stays out of the public catalogue.
alter table public.reservations add column partner_operation_id uuid;
alter table public.reservations add column actual_vehicle jsonb;
alter table public.reservations add column fleet_vehicle_id uuid generated always as
 (case when partner_operation_id is null then vehicle_id else null end) stored;
alter table public.reservations add constraint partner_vehicle_pair check
 ((partner_operation_id is null or actual_vehicle is not null));
alter table public.reservations drop constraint reservations_no_confirmed_overlap;
alter table public.reservations add constraint reservations_no_confirmed_overlap exclude using gist
 (fleet_vehicle_id with =, tstzrange(pickup_at,return_at,'[)') with &&)
 where (status in ('confirmed'::public.reservation_status,'in_progress'::public.reservation_status));
create index reservations_fleet_vehicle_idx on public.reservations(fleet_vehicle_id);

create table public.partner_vehicle_assignments (
 operation_id uuid primary key,
 id uuid generated always as (operation_id) stored unique,
 reservation_id uuid not null references public.reservations(id),
 vehicle_key text not null,
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>starts_at),
 vehicle jsonb not null,
 active boolean not null default true,
 assigned_by uuid not null references public.profiles(id),
 assigned_at timestamptz not null default now(),
 released_at timestamptz,
 constraint partner_assignments_no_overlap exclude using gist
 (vehicle_key with =,tstzrange(starts_at,ends_at,'[)') with &&) where(active)
);
create unique index partner_one_active_per_reservation on public.partner_vehicle_assignments(reservation_id) where(active);
alter table public.partner_vehicle_assignments enable row level security;
create policy partner_assignments_owner_read on public.partner_vehicle_assignments for select to authenticated using(public.is_owner());
revoke all on public.partner_vehicle_assignments from anon,authenticated;
grant select on public.partner_vehicle_assignments to authenticated;
grant all on public.partner_vehicle_assignments to service_role;
create trigger partner_assignment_audit after insert or update or delete on public.partner_vehicle_assignments
 for each row execute function public.audit_record_change();

create function public.assign_partner_vehicle(p_actor uuid,p_operation uuid,p_reservation uuid,p_expected_updated_at timestamptz,p_vehicle jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.reservations%rowtype; a public.partner_vehicle_assignments%rowtype;
 v_key text; v_start timestamptz; v_end timestamptz; v_vehicle jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and is_active) then
  raise exception using errcode='42501',message='owner_required'; end if;
 select * into b from public.reservations where id=p_reservation for update;
 if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
 v_key:=regexp_replace(upper(btrim(p_vehicle->>'registration')),'[[:space:]/-]','','g');
 v_start:=(p_vehicle->>'startsAt')::timestamptz; v_end:=(p_vehicle->>'endsAt')::timestamptz;
 v_vehicle:=jsonb_build_object('vehicleName',btrim(p_vehicle->>'vehicleName'),'registration',btrim(p_vehicle->>'registration'),
 'insuranceExcess',(p_vehicle->>'insuranceExcess')::numeric,'insuranceExpiry',p_vehicle->>'insuranceExpiry');
 if p_operation is null or v_key is null or length(v_key)<2 or length(v_key)>100 or
 nullif(v_vehicle->>'vehicleName','') is null or length(v_vehicle->>'vehicleName')>500 or
 v_start is null or v_end is null or v_end<=v_start or
 (p_vehicle->>'insuranceExcess')::numeric is null or (p_vehicle->>'insuranceExcess')::numeric<0 or
 nullif(p_vehicle->>'insuranceExpiry','') is null then
  raise exception using errcode='22023',message='partner_invalid'; end if;
 -- Idempotent retry never changes a vehicle or resurrects a released assignment.
 select * into a from public.partner_vehicle_assignments where operation_id=p_operation;
 if found then
  if a.reservation_id=b.id and a.active and b.partner_operation_id=p_operation and a.vehicle=v_vehicle
   and a.starts_at=v_start and a.ends_at=v_end then return jsonb_build_object('assigned',true,'replayed',true); end if;
  raise exception using errcode='P0001',message='partner_request_changed';
 end if;
 if b.updated_at is distinct from p_expected_updated_at then raise exception using errcode='P0001',message='reservation_changed'; end if;
 if b.status<>'confirmed' or b.pickup_at<=now() or b.contract_prepared_at is not null or b.partner_operation_id is not null then
  raise exception using errcode='P0001',message='partner_assignment_blocked'; end if;
 if v_start>b.pickup_at or v_end<b.return_at or (p_vehicle->>'insuranceExpiry')::date<(b.return_at at time zone 'Africa/Casablanca')::date then
  raise exception using errcode='P0001',message='partner_period_invalid'; end if;
 if (p_vehicle->>'insuranceExcess')::numeric<>b.franchise_assurance_amount then
  raise exception using errcode='P0001',message='partner_franchise_mismatch'; end if;
 if exists(select 1 from public.vehicles where regexp_replace(upper(registration_number),'[[:space:]/-]','','g')=v_key) then
  raise exception using errcode='P0001',message='partner_is_fleet_vehicle'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(b.vehicle_id::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('partner:'||v_key,0));
 insert into public.partner_vehicle_assignments(operation_id,reservation_id,vehicle_key,starts_at,ends_at,vehicle,assigned_by)
 values(p_operation,b.id,v_key,v_start,v_end,v_vehicle,p_actor);
 update public.reservations set partner_operation_id=p_operation,actual_vehicle=v_vehicle,updated_by=p_actor where id=b.id;
 update public.reservation_holds set released_at=now(),release_reason='partner_assignment' where reservation_id=b.id and released_at is null;
 return jsonb_build_object('assigned',true,'replayed',false);
end; $$;
revoke all on function public.assign_partner_vehicle(uuid,uuid,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.assign_partner_vehicle(uuid,uuid,uuid,timestamptz,jsonb) to service_role;

create function public.release_partner_vehicle(p_actor uuid,p_operation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.reservations%rowtype; a public.partner_vehicle_assignments%rowtype;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and is_active) then
  raise exception using errcode='42501',message='owner_required'; end if;
 select * into a from public.partner_vehicle_assignments where operation_id=p_operation;
 if not found then raise exception using errcode='P0002',message='partner_assignment_not_found'; end if;
 select * into b from public.reservations where id=a.reservation_id for update;
 if not a.active and b.partner_operation_id is null then return jsonb_build_object('released',true); end if;
 if b.status<>'confirmed' or b.pickup_at<=now() or b.contract_prepared_at is not null or b.partner_operation_id is distinct from p_operation then
  raise exception using errcode='P0001',message='partner_assignment_blocked'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(b.vehicle_id::text,0));
 if not exists(select 1 from public.vehicles where id=b.vehicle_id and status='active') or
 exists(select 1 from public.reservations r where r.id<>b.id and r.fleet_vehicle_id=b.vehicle_id and r.status in('confirmed','in_progress') and r.pickup_at<b.return_at and r.return_at>b.pickup_at) or
 exists(select 1 from public.vehicle_blocks v where v.vehicle_id=b.vehicle_id and v.starts_at<b.return_at and v.ends_at>b.pickup_at) or
 exists(select 1 from public.reservation_holds h where h.reservation_id<>b.id and h.vehicle_id=b.vehicle_id and h.released_at is null and h.expires_at>now() and h.starts_at<b.return_at and h.ends_at>b.pickup_at) then
  raise exception using errcode='P0001',message='original_vehicle_unavailable'; end if;
 update public.reservations set partner_operation_id=null,actual_vehicle=(select jsonb_build_object('vehicleName',brand||' '||model,'registration',registration_number,'insuranceExcess',b.franchise_assurance_amount) from public.vehicles where id=b.vehicle_id),updated_by=p_actor where id=b.id;
 update public.partner_vehicle_assignments set active=false,released_at=now() where operation_id=p_operation;
 return jsonb_build_object('released',true);
end; $$;
revoke all on function public.release_partner_vehicle(uuid,uuid) from public,anon,authenticated;
grant execute on function public.release_partner_vehicle(uuid,uuid) to service_role;

-- A linked allocation must exist; ordinary edits cannot move its dates or identity.
create function public.guard_partner_reservation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.partner_operation_id is not null and
 (new.vehicle_id is distinct from old.vehicle_id or new.pickup_at is distinct from old.pickup_at or new.return_at is distinct from old.return_at) then
  raise exception using errcode='P0001',message='partner_assignment_frozen'; end if;
 if new.partner_operation_id is not null and not exists(select 1 from public.partner_vehicle_assignments a
 where a.operation_id=new.partner_operation_id and a.reservation_id=new.id and (a.active or new.status in ('cancelled','completed')) and a.vehicle=new.actual_vehicle
 and a.starts_at<=new.pickup_at and a.ends_at>=new.return_at) then
  raise exception using errcode='P0001',message='partner_assignment_invalid'; end if;
 return new;
end; $$;
revoke all on function public.guard_partner_reservation() from public,anon,authenticated;
create trigger reservations_partner_guard before insert or update on public.reservations for each row execute function public.guard_partner_reservation();
create function public.close_partner_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.partner_operation_id is not null and new.status in ('cancelled','completed') and old.status is distinct from new.status then
  update public.partner_vehicle_assignments set active=false,released_at=now() where operation_id=new.partner_operation_id;
 end if;
 return new;
end; $$;
revoke all on function public.close_partner_assignment() from public,anon,authenticated;
create trigger reservations_close_partner after update of status on public.reservations for each row execute function public.close_partner_assignment();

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
    where fleet_vehicle_id = p_vehicle_id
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


create or replace function public.amend_staff_reservation(p_actor uuid,p_request jsonb,p_quote jsonb,p_paid numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_old public.reservations%rowtype; v_new public.reservations%rowtype;
  v_actor public.profiles%rowtype; v_vehicle public.vehicles%rowtype;
  v_attempt public.reservation_amendments%rowtype;
  v_id uuid := (p_request->>'reservationId')::uuid;
  v_vehicle_id uuid := (p_request->>'vehicleId')::uuid;
  v_key uuid := (p_request->>'requestKey')::uuid;
  v_start timestamptz := (p_request->>'pickupAt')::timestamptz;
  v_end timestamptz := (p_request->>'returnAt')::timestamptz;
  v_paid numeric; v_rate numeric; v_before jsonb; v_after jsonb;
begin
  select * into v_actor from public.profiles where id=p_actor for share;
  if not found or not v_actor.is_active or v_actor.role not in ('owner','receptionist') then
    raise exception using errcode='42501',message='staff_required';
  end if;
  if v_key is null or length(btrim(coalesce(p_request->>'reason',''))) not between 5 and 1000 then
    raise exception using errcode='22023',message='invalid_amendment';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('amendment:'||v_key::text,0));
  select * into v_attempt from public.reservation_amendments where request_key=v_key;
  if found then
    if v_attempt.actor_id<>p_actor or v_attempt.request<>p_request then
      raise exception using errcode='P0001',message='request_key_reused';
    end if;
    return jsonb_build_object('id',v_id,'reference',v_attempt.after_data->>'booking_reference','replayed',true);
  end if;
  -- Payments/status changes use this same reservation row lock.
  select * into v_old from public.reservations where id=v_id for update;
  if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
  if v_old.updated_at is distinct from (p_request->>'expectedUpdatedAt')::timestamptz then
    raise exception using errcode='P0001',message='reservation_changed';
  end if;
  if v_old.partner_operation_id is not null or v_old.status not in ('pending','confirmed') or v_old.pickup_at<=now() or v_old.contract_prepared_at is not null then
    raise exception using errcode='P0001',message='amendment_blocked';
  end if;
  if v_start is null or v_end is null or v_start<now() or v_end-v_start<interval '3 days' or v_end-v_start>interval '90 days' then
    raise exception using errcode='22023',message='invalid_reservation_dates';
  end if;
  -- Deterministic vehicle order for swaps; public checkout uses the same locks.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_old.vehicle_id::text,v_vehicle_id::text),0));
  if v_old.vehicle_id<>v_vehicle_id then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(v_old.vehicle_id::text,v_vehicle_id::text),0));
  end if;
  select * into v_vehicle from public.vehicles where id=v_vehicle_id for share;
  if not found or v_vehicle.status<>'active' then raise exception using errcode='P0001',message='vehicle_unavailable'; end if;
  v_rate := case when v_vehicle_id=v_old.vehicle_id then v_old.daily_rate_locked else v_vehicle.daily_rate end;
  if v_rate is distinct from (p_quote->>'dailyRateDh')::numeric or v_vehicle.security_deposit is distinct from (p_quote->>'securityDepositDh')::numeric
    or (p_quote->>'totalAmountDh')::numeric is null or (p_quote->>'totalAmountDh')::numeric<0 then
    raise exception using errcode='P0001',message='rate_changed';
  end if;
  if exists(select 1 from public.payments where reservation_id=v_id and status='pending')
    or exists(select 1 from public.reservation_holds where reservation_id=v_id and released_at is null and expires_at>now() and v_old.status='pending') then
    raise exception using errcode='P0001',message='checkout_in_progress';
  end if;
  if exists(select 1 from public.reservations r where r.id<>v_id and r.fleet_vehicle_id=v_vehicle_id and r.status in ('confirmed','in_progress') and r.pickup_at<v_end and r.return_at>v_start)
    or exists(select 1 from public.vehicle_blocks b where b.vehicle_id=v_vehicle_id and b.starts_at<v_end and b.ends_at>v_start)
    or exists(select 1 from public.reservation_holds h where h.reservation_id<>v_id and h.vehicle_id=v_vehicle_id and h.released_at is null and h.expires_at>now() and h.starts_at<v_end and h.ends_at>v_start) then
    raise exception using errcode='P0001',message='vehicle_unavailable';
  end if;
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_paid
    from public.payments where reservation_id=v_id and status='completed';
  if v_paid is distinct from p_paid then raise exception using errcode='P0001',message='payments_changed'; end if;
  if (p_quote->>'totalAmountDh')::numeric<v_paid then raise exception using errcode='P0001',message='refund_required'; end if;
  -- No customer/status/payment-mode/payment mutation. Invalidate old checkout.
  update public.reservations set vehicle_id=v_vehicle_id,pickup_at=v_start,return_at=v_end,
    pickup_location=p_request->>'pickupLocation',return_location=p_request->>'returnLocation',
    delivery_address=nullif(p_request->>'deliveryAddress',''),flight_number=nullif(p_request->>'flightNumber',''),
    daily_rate_locked=v_rate,delivery_fee=(p_quote->>'deliveryFeeDh')::numeric,
    discount_amount=(p_quote->>'discountDh')::numeric,total_amount=(p_quote->>'totalAmountDh')::numeric,
    required_advance=(p_quote->>'requiredAdvanceDh')::numeric,selected_options=p_quote->'options',pricing_snapshot=p_quote,
    hold_expires_at=null,checkout_payment_key=gen_random_uuid(),updated_by=p_actor
  where id=v_id returning * into v_new;
  update public.reservation_holds set released_at=now(),release_reason='staff_amendment' where reservation_id=v_id and released_at is null;
  v_before := to_jsonb(v_old)-'public_token'-'checkout_payment_key'-'staff_creation_request';
  v_after := to_jsonb(v_new)-'public_token'-'checkout_payment_key'-'staff_creation_request';
  insert into public.reservation_amendments(request_key,reservation_id,actor_id,reason,request,before_data,after_data)
    values(v_key,v_id,p_actor,btrim(p_request->>'reason'),p_request,v_before,v_after);
  insert into public.audit_logs(table_name,record_id,action,old_data,new_data,changed_by)
    values('reservations',v_id,'STAFF_AMEND',v_before,v_after||jsonb_build_object('amendmentReason',p_request->>'reason'),p_actor);
  return jsonb_build_object('id',v_id,'reference',v_new.booking_reference,'replayed',false);
end; $$;
revoke all on function public.amend_staff_reservation(uuid,jsonb,jsonb,numeric) from public,anon,authenticated;
grant execute on function public.amend_staff_reservation(uuid,jsonb,jsonb,numeric) to service_role;

-- Coordinate maintenance blocks with booking/confirmation locks, including pending paid holds.
create or replace function public.check_vehicle_block_booking_conflicts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.vehicle_id::text,0));
  if exists (
    select 1 from public.reservations r
    where r.fleet_vehicle_id=new.vehicle_id
      and r.status in ('confirmed','in_progress')
      and r.pickup_at<new.ends_at and r.return_at>new.starts_at
  ) or exists (
    select 1 from public.reservation_holds h
    where h.vehicle_id=new.vehicle_id and h.released_at is null and h.expires_at>now()
      and h.starts_at<new.ends_at and h.ends_at>new.starts_at
  ) then
    raise exception using errcode='P0001',message='vehicle_block_booking_conflict';
  end if;
  return new;
end;
$$;
revoke all on function public.check_vehicle_block_booking_conflicts() from public;
drop trigger if exists vehicle_block_booking_conflicts on public.vehicle_blocks;
create trigger vehicle_block_booking_conflicts before insert or update of vehicle_id,starts_at,ends_at
on public.vehicle_blocks for each row execute function public.check_vehicle_block_booking_conflicts();
