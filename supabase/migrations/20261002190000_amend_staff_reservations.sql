-- Additive only: prior migrations have already been deployed.
alter table public.reservations add column contract_prepared_at timestamptz;
create table public.reservation_amendments (
  request_key uuid primary key,
  reservation_id uuid not null references public.reservations(id),
  actor_id uuid not null references public.profiles(id),
  reason text not null check(length(btrim(reason)) between 5 and 1000),
  request jsonb not null,
  before_data jsonb not null,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.reservation_amendments enable row level security;
create policy "owner reads reservation amendments" on public.reservation_amendments
for select to authenticated using (public.is_owner());
revoke all on public.reservation_amendments from anon,authenticated;
grant select on public.reservation_amendments to authenticated;
grant all on public.reservation_amendments to service_role;

-- Shared row lock makes contract preparation and operational amendments exclusive.
create function public.freeze_reservation_contract(p_id uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_row public.reservations%rowtype;
begin
  select * into v_row from public.reservations where id=p_id and public_token=p_token for update;
  if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
  if v_row.contract_prepared_at is null then
    update public.reservations set contract_prepared_at=now() where id=p_id;
  end if;
  return true;
end; $$;
revoke all on function public.freeze_reservation_contract(uuid,uuid) from public,anon,authenticated;
grant execute on function public.freeze_reservation_contract(uuid,uuid) to service_role;

create function public.amend_staff_reservation(p_actor uuid,p_request jsonb,p_quote jsonb,p_paid numeric)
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
  if v_old.status not in ('pending','confirmed') or v_old.pickup_at<=now() or v_old.contract_prepared_at is not null then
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
  if exists(select 1 from public.reservations r where r.id<>v_id and r.vehicle_id=v_vehicle_id and r.status in ('confirmed','in_progress') and r.pickup_at<v_end and r.return_at>v_start)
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
