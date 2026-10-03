-- Owner-approved rental-payment refunds and accounting corrections.
-- Original payment rows remain immutable; approvals create separate refund rows.
create table public.payment_adjustments(
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  request jsonb not null,
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  payment_id uuid not null references public.payments(id) on delete restrict,
  kind text not null check(kind in ('refund','correction')),
  amount numeric(12,2) not null check(amount>0),
  reason text not null,
  evidence text not null,
  refund_method text check(refund_method in ('cash','transfer','terminal')),
  external_reference text,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  requested_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  decision_reason text,
  resulting_payment_id uuid unique references public.payments(id) on delete restrict
);
create index payment_adjustments_reservation_idx on public.payment_adjustments(reservation_id,created_at desc);
create index payment_adjustments_payment_idx on public.payment_adjustments(payment_id,status);
alter table public.payment_adjustments enable row level security;
create policy payment_adjustments_staff_read on public.payment_adjustments for select to authenticated using(public.is_active_staff());
grant select on public.payment_adjustments to authenticated;
grant all on public.payment_adjustments to service_role;
revoke insert,update,delete on public.payment_adjustments from anon,authenticated;
create trigger payment_adjustments_audit after insert or update or delete on public.payment_adjustments for each row execute function public.audit_record_change();

create function public.manage_payment_adjustment(p_request jsonb)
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
      or length(v_reason)<5 or length(v_reason)>1000 or length(v_evidence)<3 or length(v_evidence)>1000 or length(v_reference)>120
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
    if v_payment.direction<>'payment' or v_payment.status<>'completed' then raise exception using errcode='P0001',message='completed_payment_required'; end if;
    if v_payment.method='online' then raise exception using errcode='P0001',message='online_refund_provider_required'; end if;
    select coalesce(sum(amount),0) into v_used from public.payment_adjustments where payment_id=v_payment_id and status in ('pending','approved');
    select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_net_paid from public.payments where reservation_id=v_reservation_id and status='completed';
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
  if v_payment.direction<>'payment' or v_payment.status<>'completed' then raise exception using errcode='P0001',message='completed_payment_required'; end if;
  select coalesce(sum(amount),0) into v_used from public.payment_adjustments where payment_id=v_adjustment.payment_id and status='approved';
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_net_paid from public.payments where reservation_id=v_reservation_id and status='completed';
  if v_adjustment.amount>least(v_payment.amount-v_used,v_net_paid) then raise exception using errcode='P0001',message='adjustment_exceeds_available'; end if;
  v_payment_method:=case when v_adjustment.kind='correction' then v_payment.method when v_adjustment.refund_method='cash' then 'cash'::public.payment_method when v_adjustment.refund_method='transfer' then 'bank_transfer'::public.payment_method else 'card_terminal'::public.payment_method end;
  insert into public.payments(reservation_id,direction,status,method,amount,external_reference,notes,recorded_by,completed_at,metadata,receipt_snapshot)
    values(v_reservation_id,'refund','completed',v_payment_method,v_adjustment.amount,v_adjustment.external_reference,
      case when v_adjustment.kind='correction' then 'Correction comptable : ' else 'Remboursement client : ' end||v_adjustment.reason,v_actor,now(),
      jsonb_build_object('adjustmentRequestId',v_adjustment.id,'sourcePaymentId',v_adjustment.payment_id,'adjustmentKind',v_adjustment.kind,'requestedBy',v_adjustment.requested_by,'evidence',v_adjustment.evidence,'decisionReason',v_reason),
      jsonb_build_object('booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_net_paid-v_adjustment.amount,'adjustmentKind',v_adjustment.kind,'reason',v_adjustment.reason,
        'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id))) returning id into v_result;
  update public.payment_adjustments set status='approved',decided_by=v_actor,decided_at=now(),decision_reason=v_reason,resulting_payment_id=v_result where id=v_id;
  return v_id;
end; $$;
revoke all on function public.manage_payment_adjustment(jsonb) from public,anon;
grant execute on function public.manage_payment_adjustment(jsonb) to authenticated;
