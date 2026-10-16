-- Retry identities contain no customer fields or public capability tokens.
create table public.public_booking_requests(
 request_key uuid primary key,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),
 reservation_id uuid not null unique references public.reservations(id) on delete restrict,
 created_at timestamptz not null default now()
);
alter table public.public_booking_requests enable row level security;
revoke all on public.public_booking_requests from public,anon,authenticated;
grant select,insert on public.public_booking_requests to service_role;

-- A null request is a read-only recovery probe. Only the server may call this RPC.
create function public.create_public_reservation_once(p_request_key uuid,p_request_hash text,p_request jsonb default null)
returns table(reservation_id uuid,public_token uuid,booking_reference text,hold_expires_at timestamptz,payment_amount numeric,payment_mode text,checkout_method text)
language plpgsql security definer set search_path='' as $$
declare v_existing public.public_booking_requests%rowtype; v_created record; v_reservation_id uuid;
begin
 if p_request_key is null or p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$' then
  raise exception using errcode='22023',message='invalid_booking_request';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text,0));
 select * into v_existing from public.public_booking_requests where request_key=p_request_key;
 if found then
  if v_existing.request_hash<>p_request_hash then raise exception using errcode='P0001',message='booking_retry_changed'; end if;
  v_reservation_id:=v_existing.reservation_id;
 elsif p_request is null then
  return;
 else
  if jsonb_typeof(p_request)<>'object' or (p_request->'p_pricing_snapshot'->>'checkoutMethod') is distinct from 'pay_later' then
   raise exception using errcode='22023',message='invalid_booking_request';
  end if;
  select * into v_created from public.create_public_reservation(
   (p_request->>'p_vehicle_id')::uuid,(p_request->>'p_pickup_at')::timestamptz,(p_request->>'p_return_at')::timestamptz,
   p_request->>'p_pickup_location',p_request->>'p_return_location',p_request->>'p_delivery_address',p_request->>'p_flight_number',
   p_request->>'p_locale',p_request->>'p_payment_mode',p_request->>'p_customer_name',p_request->>'p_customer_phone',
   p_request->>'p_customer_email',p_request->>'p_customer_message',(p_request->>'p_daily_rate')::numeric,
   (p_request->>'p_delivery_fee')::numeric,(p_request->>'p_total_amount')::numeric,(p_request->>'p_required_advance')::numeric,
   p_request->'p_selected_options',p_request->'p_pricing_snapshot',(p_request->>'p_hold_expires_at')::timestamptz
  );
  v_reservation_id:=v_created.reservation_id;
  insert into public.public_booking_requests(request_key,request_hash,reservation_id) values(p_request_key,p_request_hash,v_reservation_id);
  -- Creation and pay-later hold release commit together, never as partial success.
  update public.reservation_holds set released_at=now(),release_reason='pay_later_pending_review'
   where public.reservation_holds.reservation_id=v_reservation_id and released_at is null;
 end if;
 return query select r.id,r.public_token,r.booking_reference,r.hold_expires_at,r.required_advance,r.payment_mode,r.pricing_snapshot->>'checkoutMethod'
  from public.reservations r where r.id=v_reservation_id;
end $$;
revoke all on function public.create_public_reservation_once(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.create_public_reservation_once(uuid,text,jsonb) to service_role;
