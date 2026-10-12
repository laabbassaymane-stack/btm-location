-- Private mirrors of server-verified CMS documents. No completed dossier backfill.
create function public.payment_is_real(p_provider text,p_metadata jsonb,p_reference text default null)
returns boolean language sql immutable parallel safe set search_path='' as $$
 select lower(btrim(coalesce(p_provider,'')))<>'demo'
   and upper(btrim(coalesce(p_reference,''))) not like 'DEMO-%'
   and lower(btrim(coalesce(p_metadata->>'simulated','false'))) not in ('true','1','yes');
$$;
revoke all on function public.payment_is_real(text,jsonb,text) from public;
grant execute on function public.payment_is_real(text,jsonb,text) to anon,authenticated,service_role;

create table public.reservation_handover_evidence (
 reservation_id uuid not null references public.reservations(id) on delete cascade,
 kind text not null check(kind in ('contract','departure_inspection')),
 document_id uuid not null, document_hash text not null check(document_hash ~ '^[a-f0-9]{64}$'),
 booking_binding jsonb not null, licences jsonb not null default '{}',
 verified_at timestamptz not null default now(), primary key(reservation_id,kind)
);
alter table public.reservation_handover_evidence enable row level security;
revoke all on public.reservation_handover_evidence from public,anon,authenticated;
grant select,insert,update,delete on public.reservation_handover_evidence to service_role;

create function public.handover_booking_binding(p_booking public.reservations)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'customerId',p_booking.customer_id,'vehicleId',p_booking.vehicle_id,'partnerOperationId',p_booking.partner_operation_id,
  'customerName',(select full_name from public.customers where id=p_booking.customer_id),
  'vehicleName',coalesce(p_booking.actual_vehicle->>'vehicleName',(select btrim(brand||' '||model) from public.vehicles where id=p_booking.vehicle_id)),
  'registration',coalesce(p_booking.actual_vehicle->>'registration',(select registration_number from public.vehicles where id=p_booking.vehicle_id)),
  'pickupEpoch',floor(extract(epoch from p_booking.pickup_at)*1000)/1000,
  'returnEpoch',floor(extract(epoch from p_booking.return_at)*1000)/1000,
  'totalDh',p_booking.total_amount,'franchiseDh',p_booking.franchise_assurance_amount);
$$;
revoke all on function public.handover_booking_binding(public.reservations) from public,anon,authenticated;
grant execute on function public.handover_booking_binding(public.reservations) to service_role;

create function public.record_handover_evidence(p_reservation uuid,p_kind text,p_document uuid,p_hash text,p_binding jsonb,p_licences jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_booking public.reservations%rowtype;
begin
 select * into v_booking from public.reservations where id=p_reservation for update;
 if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
 if v_booking.status<>'confirmed' then raise exception using errcode='P0001',message='handover_evidence_status'; end if;
 if p_binding is distinct from public.handover_booking_binding(v_booking) then raise exception using errcode='P0001',message='handover_document_changed'; end if;
 if p_kind not in ('contract','departure_inspection') or p_document is null or p_hash is null or p_hash !~ '^[a-f0-9]{64}$'
   or jsonb_typeof(p_licences)<>'object' then raise exception using errcode='22023',message='invalid_handover_evidence'; end if;
 insert into public.reservation_handover_evidence(reservation_id,kind,document_id,document_hash,booking_binding,licences)
 values(p_reservation,p_kind,p_document,p_hash,p_binding,p_licences)
 on conflict(reservation_id,kind) do update set document_id=excluded.document_id,document_hash=excluded.document_hash,
 booking_binding=excluded.booking_binding,licences=excluded.licences,verified_at=now()
 where (reservation_handover_evidence.document_id,reservation_handover_evidence.document_hash,reservation_handover_evidence.booking_binding,reservation_handover_evidence.licences)
 is distinct from (excluded.document_id,excluded.document_hash,excluded.booking_binding,excluded.licences);
 return true;
end; $$;
revoke all on function public.record_handover_evidence(uuid,text,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.record_handover_evidence(uuid,text,uuid,text,jsonb,jsonb) to service_role;

create function public.handover_licence_valid(p_issued text,p_expiry text,p_pickup timestamptz,p_return timestamptz)
returns boolean language plpgsql stable set search_path='' as $$
declare v_issued date;v_expiry date;v_pickup date;v_return date;v_anniversary text;
begin
 if p_issued is null or p_expiry is null or p_issued !~ '^\d{4}-\d{2}-\d{2}$' or p_expiry !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
 begin v_issued:=p_issued::date;v_expiry:=p_expiry::date;exception when others then return false;end;
 v_pickup:=(p_pickup at time zone 'Africa/Casablanca')::date;
 v_return:=(p_return at time zone 'Africa/Casablanca')::date;
 -- Same calendar-anniversary comparison as the server (not 730 days).
 v_anniversary:=(extract(year from v_issued)::integer+2)::text||to_char(v_issued,'-MM-DD');
 -- Signing may happen in advance; physically handing over early must not advance eligibility.
 return v_anniversary<=to_char(v_pickup,'YYYY-MM-DD')
   and v_anniversary<=to_char((now() at time zone 'Africa/Casablanca')::date,'YYYY-MM-DD') and v_expiry>=v_return
   and v_expiry>=(now() at time zone 'Africa/Casablanca')::date;
end; $$;
revoke all on function public.handover_licence_valid(text,text,timestamptz,timestamptz) from public,anon,authenticated;

create function public.guard_handover_documents()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_contract public.reservation_handover_evidence%rowtype;v_departure public.reservation_handover_evidence%rowtype;v_binding jsonb;v_second boolean;
begin
 if new.status='in_progress' and (tg_op='INSERT' or old.status is distinct from 'in_progress') then
  v_binding:=public.handover_booking_binding(new);
  select * into v_contract from public.reservation_handover_evidence where reservation_id=new.id and kind='contract' for share;
  if not found then raise exception using errcode='P0001',message='signed_contract_required'; end if;
  if v_contract.booking_binding is distinct from v_binding then raise exception using errcode='P0001',message='handover_document_changed'; end if;
  if not public.handover_licence_valid(v_contract.licences->>'driverIssued',v_contract.licences->>'driverExpiry',new.pickup_at,new.return_at) then raise exception using errcode='P0001',message='driver_licence_required'; end if;
  v_second:=coalesce((v_contract.licences->>'hasSecond')::boolean,false) or exists(select 1 from jsonb_array_elements(new.selected_options) option where option->>'id'='driver');
  if v_second and not public.handover_licence_valid(v_contract.licences->>'secondIssued',v_contract.licences->>'secondExpiry',new.pickup_at,new.return_at) then raise exception using errcode='P0001',message='second_driver_licence_required'; end if;
  select * into v_departure from public.reservation_handover_evidence where reservation_id=new.id and kind='departure_inspection' for share;
  if not found then raise exception using errcode='P0001',message='validated_departure_required'; end if;
  if v_departure.booking_binding is distinct from v_binding then raise exception using errcode='P0001',message='handover_document_changed'; end if;
 end if;
 return new;
end; $$;
revoke all on function public.guard_handover_documents() from public,anon,authenticated;
-- Existing fund guards remain in force; this guard cannot be bypassed by the owner or a direct UPDATE.
create trigger reservations_handover_document_guard before insert or update on public.reservations for each row execute function public.guard_handover_documents();

create or replace view public.reservation_financials with(security_invoker=true) as
select r.id as reservation_id,r.booking_reference,r.total_amount,
coalesce(sum(case when p.status='completed' and public.payment_is_real(p.provider,p.metadata,p.external_reference) then case when p.direction='refund' then -p.amount else p.amount end else 0 end),0) as paid_amount,
greatest(r.total_amount-coalesce(sum(case when p.status='completed' and public.payment_is_real(p.provider,p.metadata,p.external_reference) then case when p.direction='refund' then -p.amount else p.amount end else 0 end),0),0) as remaining_amount
from public.reservations r left join public.payments p on p.reservation_id=r.id group by r.id;

-- Updated real-payment aggregates. Existing RPC grants and guards are preserved.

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
        and p.status = 'completed' and public.payment_is_real(p.provider,p.metadata,p.external_reference);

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
    and p.status = 'completed' and public.payment_is_real(p.provider,p.metadata,p.external_reference);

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
  if exists(select 1 from public.payments where reservation_id=v_id and status='pending' and public.payment_is_real(provider,metadata,external_reference))
    or exists(select 1 from public.reservation_holds where reservation_id=v_id and released_at is null and expires_at>now() and v_old.status='pending') then
    raise exception using errcode='P0001',message='checkout_in_progress';
  end if;
  if exists(select 1 from public.reservations r where r.id<>v_id and r.fleet_vehicle_id=v_vehicle_id and r.status in ('confirmed','in_progress') and r.pickup_at<v_end and r.return_at>v_start)
    or exists(select 1 from public.vehicle_blocks b where b.vehicle_id=v_vehicle_id and b.starts_at<v_end and b.ends_at>v_start)
    or exists(select 1 from public.reservation_holds h where h.reservation_id<>v_id and h.vehicle_id=v_vehicle_id and h.released_at is null and h.expires_at>now() and h.starts_at<v_end and h.ends_at>v_start) then
    raise exception using errcode='P0001',message='vehicle_unavailable';
  end if;
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_paid
    from public.payments where reservation_id=v_id and status='completed' and public.payment_is_real(provider,metadata,external_reference);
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

create or replace function public.collect_staff_payment(p_request jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := auth.uid(); v_booking public.reservations%rowtype;
  v_payment public.payments%rowtype; v_key uuid; v_id uuid; v_amount numeric;
  v_method public.payment_method; v_reference text; v_notes text; v_paid numeric; v_pending numeric;
begin
  perform 1 from public.profiles where id=v_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
  v_key := (p_request->>'requestKey')::uuid; v_id := (p_request->>'reservationId')::uuid;
  v_amount := (p_request->>'amountDh')::numeric;
  v_method := case p_request->>'method' when 'cash' then 'cash'::public.payment_method when 'transfer' then 'bank_transfer'::public.payment_method when 'terminal' then 'card_terminal'::public.payment_method end;
  v_reference := btrim(coalesce(p_request->>'reference','')); v_notes := btrim(coalesce(p_request->>'notes',''));
  if v_key is null or v_id is null or v_amount is null or v_amount <= 0 or v_amount > 9999999999.99 or v_amount <> round(v_amount,2) or v_method is null
    or length(v_reference)>120 or upper(v_reference) like 'DEMO-%' or length(v_notes)>1000 or (v_method <> 'cash' and length(v_reference)<3) then
    raise exception using errcode='22023',message='invalid_manual_payment';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_key::text,0));
  select * into v_payment from public.payments where staff_request_key=v_key;
  if found then
    if not public.payment_is_real(v_payment.provider,v_payment.metadata,v_payment.external_reference) then raise exception using errcode='P0001',message='real_payment_required'; end if;
    if v_payment.recorded_by is distinct from v_actor or v_payment.reservation_id<>v_id or v_payment.amount<>v_amount or v_payment.method<>v_method or coalesce(v_payment.external_reference,'')<>v_reference or coalesce(v_payment.notes,'')<>v_notes then
      raise exception using errcode='P0001',message='payment_retry_changed';
    end if;
    return v_payment.id;
  end if;
  select * into v_booking from public.reservations where id=v_id for update;
  if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
  if v_booking.status='cancelled' then raise exception using errcode='P0001',message='reservation_cancelled'; end if;
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_paid from public.payments where reservation_id=v_id and status='completed' and public.payment_is_real(provider,metadata,external_reference);
  select coalesce(sum(amount),0) into v_pending from public.payments where reservation_id=v_id and direction='payment' and status='pending' and public.payment_is_real(provider,metadata,external_reference);
  -- Pending transfers/online payments are not paid, but prevent accidental duplicate collection.
  if v_amount > greatest(v_booking.total_amount-v_paid-v_pending,0) then raise exception using errcode='P0001',message='payment_exceeds_collectible_balance'; end if;
  insert into public.payments(reservation_id,amount,method,status,external_reference,notes,recorded_by,completed_at,staff_request_key)
  values(v_id,v_amount,v_method,case when v_method='bank_transfer' then 'pending'::public.payment_status else 'completed'::public.payment_status end,nullif(v_reference,''),nullif(v_notes,''),v_actor,case when v_method='bank_transfer' then null else now() end,v_key) returning * into v_payment;
  if v_payment.status='completed' then
    update public.payments set receipt_snapshot=jsonb_build_object('realPaymentBalanceVersion',1,'booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_paid+v_amount,
      'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id)) where id=v_payment.id;
  end if;
  return v_payment.id;
end; $$;

create or replace function public.verify_staff_transfer(p_payment uuid,p_accept boolean,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_payment public.payments%rowtype; v_booking public.reservations%rowtype; v_paid numeric; v_reservation uuid;
begin
  perform 1 from public.profiles where id=v_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
  if p_accept is null or length(btrim(coalesce(p_reason,'')))<5 or length(p_reason)>1000 then raise exception using errcode='22023',message='verification_reason_required'; end if;
  select reservation_id into v_reservation from public.payments where id=p_payment;
  if not found then raise exception using errcode='P0002',message='payment_not_found'; end if;
  -- Same reservation-first lock order as collection, refunds and amendments.
  select * into v_booking from public.reservations where id=v_reservation for update;
  select * into v_payment from public.payments where id=p_payment for update;
  if not public.payment_is_real(v_payment.provider,v_payment.metadata,v_payment.external_reference) then raise exception using errcode='P0001',message='real_payment_required'; end if;
  if v_payment.method<>'bank_transfer' or v_payment.staff_request_key is null then raise exception using errcode='42501',message='manual_transfer_only'; end if;
  if v_payment.status<>'pending' then
    if (p_accept and v_payment.status='completed') or (not p_accept and v_payment.status='failed') then return p_payment; end if;
    raise exception using errcode='P0001',message='payment_already_resolved';
  end if;
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_paid from public.payments where reservation_id=v_reservation and status='completed' and public.payment_is_real(provider,metadata,external_reference);
  if p_accept and (v_booking.status='cancelled' or v_payment.amount>v_booking.total_amount-v_paid) then raise exception using errcode='P0001',message='payment_verification_conflict'; end if;
  update public.payments set status=case when p_accept then 'completed'::public.payment_status else 'failed'::public.payment_status end,completed_at=case when p_accept then now() else null end,
    receipt_snapshot=case when p_accept then jsonb_build_object('realPaymentBalanceVersion',1,'booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_paid+v_payment.amount,
      'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id)) else null end where id=p_payment;
  insert into public.audit_logs(table_name,record_id,action,changed_by,new_data) values('payments',p_payment,case when p_accept then 'BANK_VERIFIED' else 'BANK_REJECTED' end,v_actor,jsonb_build_object('reason',btrim(p_reason),'amount',v_payment.amount,'reference',v_payment.external_reference));
  return p_payment;
end; $$;

create or replace function public.guard_rental_payment_before_handover()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_paid numeric;
begin
  if new.status='in_progress' and (tg_op='INSERT' or old.status is distinct from 'in_progress') then
    select coalesce(sum(case when direction='refund' then -amount else amount end),0)
      into v_paid from public.payments
      where reservation_id=new.id and status='completed' and public.payment_is_real(provider,metadata,external_reference);
    if v_paid<new.total_amount then
      raise exception using errcode='P0001',message='rental_balance_required';
    end if;
  end if;
  return new;
end; $$;

create or replace function public.audit_vehicle_handover()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_paid numeric; v_held numeric;
begin
  select coalesce(sum(case when direction='refund' then -amount else amount end),0)
    into v_paid from public.payments where reservation_id=new.id and status='completed' and public.payment_is_real(provider,metadata,external_reference);
  select coalesce(sum(case when kind='collection' then amount else -amount end),0)
    into v_held from public.guarantee_entries where reservation_id=new.id and status='completed';
  insert into public.audit_logs(table_name,record_id,action,changed_by,old_data,new_data)
    values('reservations',new.id,'HANDOVER',auth.uid(),
      jsonb_build_object('status',old.status),
      jsonb_build_object('status',new.status,'totalDh',new.total_amount,'paidDh',v_paid,
        'franchiseAssuranceDh',new.franchise_assurance_amount,'heldDh',v_held));
  return new;
end; $$;

create or replace function public.manage_payment_adjustment(p_request jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_role text; v_action text:=p_request->>'action';
  v_key uuid; v_id uuid; v_payment_id uuid; v_reservation_id uuid; v_amount numeric;
  v_kind text; v_reason text; v_evidence text; v_method text; v_reference text;
  v_payment public.payments%rowtype; v_booking public.reservations%rowtype;
  v_adjustment public.payment_adjustments%rowtype; v_result uuid;
  v_used numeric; v_net_paid numeric; v_payment_method public.payment_method;
begin
  select role into v_role from public.profiles where id=v_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
  if v_action='request' then
    begin v_key:=(p_request->>'requestKey')::uuid; v_payment_id:=(p_request->>'paymentId')::uuid; v_amount:=(p_request->>'amountDh')::numeric; exception when others then raise exception using errcode='22023',message='invalid_adjustment'; end;
    v_kind:=p_request->>'kind';v_reason:=btrim(coalesce(p_request->>'reason',''));v_evidence:=btrim(coalesce(p_request->>'evidence',''));v_method:=nullif(p_request->>'refundMethod','');v_reference:=btrim(coalesce(p_request->>'reference',''));
    if v_key is null or v_payment_id is null or v_amount is null or v_amount<=0 or v_amount>9999999999.99 or v_amount<>round(v_amount,2) or v_kind not in ('refund','correction')
      or length(v_reason)<5 or length(v_reason)>1000 or length(v_evidence)<3 or length(v_evidence)>1000 or length(v_reference)>120 or upper(v_reference) like 'DEMO-%'
      or (v_kind='refund' and (v_method not in ('cash','transfer','terminal') or (v_method<>'cash' and length(v_reference)<3)))
      or (v_kind='correction' and (v_method is not null or length(v_reference)>0)) then raise exception using errcode='22023',message='invalid_adjustment'; end if;
    perform pg_advisory_xact_lock(hashtextextended(v_key::text,0));
    select * into v_adjustment from public.payment_adjustments where request_key=v_key;
    if found then
      if v_adjustment.requested_by is distinct from v_actor or v_adjustment.request<>p_request then raise exception using errcode='P0001',message='adjustment_retry_changed'; end if;
      return v_adjustment.id;
    end if;
    select reservation_id into v_reservation_id from public.payments where id=v_payment_id;
    if not found then raise exception using errcode='P0002',message='payment_not_found'; end if;
    select * into v_booking from public.reservations where id=v_reservation_id for update;
    select * into v_payment from public.payments where id=v_payment_id for update;
    if not public.payment_is_real(v_payment.provider,v_payment.metadata,v_payment.external_reference) then raise exception using errcode='P0001',message='real_payment_required'; end if;
  if v_payment.direction<>'payment' or v_payment.status<>'completed' then raise exception using errcode='P0001',message='completed_payment_required'; end if;
    if v_payment.method='online' then raise exception using errcode='P0001',message='online_refund_provider_required'; end if;
    select coalesce(sum(amount),0) into v_used from public.payment_adjustments where payment_id=v_payment_id and status in ('pending','approved');
    select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_net_paid from public.payments where reservation_id=v_reservation_id and status='completed' and public.payment_is_real(provider,metadata,external_reference);
    if v_amount>least(v_payment.amount-v_used,v_net_paid) then raise exception using errcode='P0001',message='adjustment_exceeds_available'; end if;
    insert into public.payment_adjustments(request_key,request,reservation_id,payment_id,kind,amount,reason,evidence,refund_method,external_reference,requested_by)
      values(v_key,p_request,v_reservation_id,v_payment_id,v_kind,v_amount,v_reason,v_evidence,v_method,nullif(v_reference,''),v_actor) returning id into v_result;
    return v_result;
  end if;
  if v_action not in ('approve','reject') or v_role<>'owner' then raise exception using errcode='42501',message='owner_required'; end if;
  begin v_id:=(p_request->>'id')::uuid; exception when others then raise exception using errcode='22023',message='invalid_adjustment_decision'; end;
  v_reason:=btrim(coalesce(p_request->>'reason',''));
  if v_id is null or length(v_reason)<5 or length(v_reason)>1000 or (v_action='approve' and coalesce((p_request->>'confirmed')::boolean,false) is not true) then raise exception using errcode='22023',message='invalid_adjustment_decision'; end if;
  select reservation_id into v_reservation_id from public.payment_adjustments where id=v_id;
  if not found then raise exception using errcode='P0002',message='adjustment_not_found'; end if;
  select * into v_booking from public.reservations where id=v_reservation_id for update;
  select * into v_adjustment from public.payment_adjustments where id=v_id for update;
  if v_adjustment.status<>'pending' then
    if (v_action='approve' and v_adjustment.status='approved') or (v_action='reject' and v_adjustment.status='rejected') then return v_adjustment.id; end if;
    raise exception using errcode='P0001',message='adjustment_already_resolved';
  end if;
  if v_action='reject' then
    update public.payment_adjustments set status='rejected',decided_by=v_actor,decided_at=now(),decision_reason=v_reason where id=v_id;
    return v_id;
  end if;
  select * into v_payment from public.payments where id=v_adjustment.payment_id for update;
  if upper(coalesce(v_adjustment.external_reference,'')) like 'DEMO-%' then raise exception using errcode='P0001',message='reserved_demo_reference'; end if;
  if not public.payment_is_real(v_payment.provider,v_payment.metadata,v_payment.external_reference) then raise exception using errcode='P0001',message='real_payment_required'; end if;
  if v_payment.direction<>'payment' or v_payment.status<>'completed' then raise exception using errcode='P0001',message='completed_payment_required'; end if;
  select coalesce(sum(amount),0) into v_used from public.payment_adjustments where payment_id=v_adjustment.payment_id and status='approved';
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_net_paid from public.payments where reservation_id=v_reservation_id and status='completed' and public.payment_is_real(provider,metadata,external_reference);
  if v_adjustment.amount>least(v_payment.amount-v_used,v_net_paid) then raise exception using errcode='P0001',message='adjustment_exceeds_available'; end if;
  v_payment_method:=case when v_adjustment.kind='correction' then v_payment.method when v_adjustment.refund_method='cash' then 'cash'::public.payment_method when v_adjustment.refund_method='transfer' then 'bank_transfer'::public.payment_method else 'card_terminal'::public.payment_method end;
  insert into public.payments(reservation_id,direction,status,method,amount,external_reference,notes,recorded_by,completed_at,metadata,receipt_snapshot)
    values(v_reservation_id,'refund','completed',v_payment_method,v_adjustment.amount,v_adjustment.external_reference,
      case when v_adjustment.kind='correction' then 'Correction comptable : ' else 'Remboursement client : ' end||v_adjustment.reason,v_actor,now(),
      jsonb_build_object('adjustmentRequestId',v_adjustment.id,'sourcePaymentId',v_adjustment.payment_id,'adjustmentKind',v_adjustment.kind,'requestedBy',v_adjustment.requested_by,'evidence',v_adjustment.evidence,'decisionReason',v_reason),
      jsonb_build_object('realPaymentBalanceVersion',1,'booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_net_paid-v_adjustment.amount,'adjustmentKind',v_adjustment.kind,'reason',v_adjustment.reason,
        'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id))) returning id into v_result;
  update public.payment_adjustments set status='approved',decided_by=v_actor,decided_at=now(),decision_reason=v_reason,resulting_payment_id=v_result where id=v_id;
  return v_id;
end; $$;
