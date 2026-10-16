-- Additive collection workflow. Existing applied migrations stay unchanged.
alter table public.payments add column staff_request_key uuid unique;
alter table public.payments add column receipt_snapshot jsonb;
create unique index staff_payment_bank_reference_unique on public.payments(method,lower(external_reference))
  where staff_request_key is not null and method in ('bank_transfer','card_terminal') and status in ('pending','completed');

-- Prevent use of the legacy RPC to bypass references and retry protection.
revoke execute on function public.record_manual_payment(uuid,numeric,public.payment_method) from authenticated;

create function public.collect_staff_payment(p_request jsonb)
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
    or length(v_reference)>120 or length(v_notes)>1000 or (v_method <> 'cash' and length(v_reference)<3) then
    raise exception using errcode='22023',message='invalid_manual_payment';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_key::text,0));
  select * into v_payment from public.payments where staff_request_key=v_key;
  if found then
    if v_payment.recorded_by is distinct from v_actor or v_payment.reservation_id<>v_id or v_payment.amount<>v_amount or v_payment.method<>v_method or coalesce(v_payment.external_reference,'')<>v_reference or coalesce(v_payment.notes,'')<>v_notes then
      raise exception using errcode='P0001',message='payment_retry_changed';
    end if;
    return v_payment.id;
  end if;
  select * into v_booking from public.reservations where id=v_id for update;
  if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
  if v_booking.status='cancelled' then raise exception using errcode='P0001',message='reservation_cancelled'; end if;
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_paid from public.payments where reservation_id=v_id and status='completed';
  select coalesce(sum(amount),0) into v_pending from public.payments where reservation_id=v_id and direction='payment' and status='pending';
  -- Pending transfers/online payments are not paid, but prevent accidental duplicate collection.
  if v_amount > greatest(v_booking.total_amount-v_paid-v_pending,0) then raise exception using errcode='P0001',message='payment_exceeds_collectible_balance'; end if;
  insert into public.payments(reservation_id,amount,method,status,external_reference,notes,recorded_by,completed_at,staff_request_key)
  values(v_id,v_amount,v_method,case when v_method='bank_transfer' then 'pending'::public.payment_status else 'completed'::public.payment_status end,nullif(v_reference,''),nullif(v_notes,''),v_actor,case when v_method='bank_transfer' then null else now() end,v_key) returning * into v_payment;
  if v_payment.status='completed' then
    update public.payments set receipt_snapshot=jsonb_build_object('booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_paid+v_amount,
      'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id)) where id=v_payment.id;
  end if;
  return v_payment.id;
end; $$;
revoke all on function public.collect_staff_payment(jsonb) from public,anon;
grant execute on function public.collect_staff_payment(jsonb) to authenticated;

create function public.verify_staff_transfer(p_payment uuid,p_accept boolean,p_reason text)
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
  if v_payment.method<>'bank_transfer' or v_payment.staff_request_key is null then raise exception using errcode='42501',message='manual_transfer_only'; end if;
  if v_payment.status<>'pending' then
    if (p_accept and v_payment.status='completed') or (not p_accept and v_payment.status='failed') then return p_payment; end if;
    raise exception using errcode='P0001',message='payment_already_resolved';
  end if;
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_paid from public.payments where reservation_id=v_reservation and status='completed';
  if p_accept and (v_booking.status='cancelled' or v_payment.amount>v_booking.total_amount-v_paid) then raise exception using errcode='P0001',message='payment_verification_conflict'; end if;
  update public.payments set status=case when p_accept then 'completed'::public.payment_status else 'failed'::public.payment_status end,completed_at=case when p_accept then now() else null end,
    receipt_snapshot=case when p_accept then jsonb_build_object('booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_paid+v_payment.amount,
      'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id)) else null end where id=p_payment;
  insert into public.audit_logs(table_name,record_id,action,changed_by,new_data) values('payments',p_payment,case when p_accept then 'BANK_VERIFIED' else 'BANK_REJECTED' end,v_actor,jsonb_build_object('reason',btrim(p_reason),'amount',v_payment.amount,'reference',v_payment.external_reference));
  return p_payment;
end; $$;
revoke all on function public.verify_staff_transfer(uuid,boolean,text) from public,anon;
grant execute on function public.verify_staff_transfer(uuid,boolean,text) to authenticated;
