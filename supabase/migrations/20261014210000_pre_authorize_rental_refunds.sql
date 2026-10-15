-- Additive workflow: old finalized adjustments retain their meaning; no payment row is rewritten.
alter table public.payment_adjustments add column workflow_version integer not null default 1 check(workflow_version in (1,2));
alter table public.payment_adjustments add column executed_by uuid references public.profiles(id);
alter table public.payment_adjustments add column executed_at timestamptz;
alter table public.payment_adjustments add column execution_reason text;
alter table public.payment_adjustments drop constraint payment_adjustments_status_check;
alter table public.payment_adjustments add constraint payment_adjustments_status_check check(status in ('pending','authorized','approved','rejected'));
alter table public.payment_adjustments add constraint payment_adjustments_authorized_check check(status<>'authorized' or (kind='refund' and workflow_version=2 and resulting_payment_id is null and decided_by is not null));
create or replace function public.manage_payment_adjustment(p_request jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_role text; v_action text:=p_request->>'action';
  v_key uuid; v_id uuid; v_payment_id uuid; v_reservation_id uuid; v_amount numeric;
  v_kind text; v_reason text; v_evidence text; v_method text; v_reference text;
  v_payment public.payments%rowtype; v_booking public.reservations%rowtype;
  v_adjustment public.payment_adjustments%rowtype; v_result uuid;
  v_used numeric; v_net_paid numeric; v_reserved numeric; v_payment_method public.payment_method;
begin
  select role into v_role from public.profiles where id=v_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
  if v_action='request' then
    begin v_key:=(p_request->>'requestKey')::uuid; v_payment_id:=(p_request->>'paymentId')::uuid; v_amount:=(p_request->>'amountDh')::numeric; exception when others then raise exception using errcode='22023',message='invalid_adjustment'; end;
    v_kind:=p_request->>'kind';v_reason:=btrim(coalesce(p_request->>'reason',''));v_evidence:=btrim(coalesce(p_request->>'evidence',''));v_method:=nullif(p_request->>'refundMethod','');v_reference:=btrim(coalesce(p_request->>'reference',''));
    if v_key is null or v_payment_id is null or v_amount is null or v_amount<=0 or v_amount>9999999999.99 or v_amount<>round(v_amount,2) or v_kind is null or v_kind not in ('refund','correction')
      or length(v_reason)<5 or length(v_reason)>1000 or length(v_evidence)<3 or length(v_evidence)>1000 or length(v_reference)>120
      or (v_kind='correction' and (v_method is not null or length(v_reference)>0)) then raise exception using errcode='22023',message='invalid_adjustment'; end if;
    perform pg_advisory_xact_lock(hashtextextended(v_key::text,0));
    select * into v_adjustment from public.payment_adjustments where request_key=v_key;
    if found then
      if v_adjustment.requested_by is distinct from v_actor or v_adjustment.request<>p_request then raise exception using errcode='P0001',message='adjustment_retry_changed'; end if;
      return v_adjustment.id;
    end if;
    -- An exact retry of a historical request returns its existing record above.
    -- Only a genuinely new request must use authorization-before-execution fields.
    if v_kind='refund' and (v_method is not null or length(v_reference)>0) then raise exception using errcode='22023',message='invalid_adjustment'; end if;
    select reservation_id into v_reservation_id from public.payments where id=v_payment_id;
    if not found then raise exception using errcode='P0002',message='payment_not_found'; end if;
    select * into v_booking from public.reservations where id=v_reservation_id for update;
    select * into v_payment from public.payments where id=v_payment_id for update;
    if v_payment.direction<>'payment' or v_payment.status<>'completed' then raise exception using errcode='P0001',message='completed_payment_required'; end if;
    if v_payment.method='online' then raise exception using errcode='P0001',message='online_refund_provider_required'; end if;
    select coalesce(sum(amount),0) into v_used from public.payment_adjustments where payment_id=v_payment_id and status in ('pending','authorized','approved');
    select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_net_paid from public.payments where reservation_id=v_reservation_id and status='completed';
    select coalesce(sum(amount),0) into v_reserved from public.payment_adjustments where reservation_id=v_reservation_id and status in ('pending','authorized');
    if v_amount>least(v_payment.amount-v_used,v_net_paid-v_reserved) then raise exception using errcode='P0001',message='adjustment_exceeds_available'; end if;
    insert into public.payment_adjustments(request_key,request,reservation_id,payment_id,kind,amount,reason,evidence,refund_method,external_reference,requested_by,workflow_version)
      values(v_key,p_request,v_reservation_id,v_payment_id,v_kind,v_amount,v_reason,v_evidence,v_method,nullif(v_reference,''),v_actor,2) returning id into v_result;
    return v_result;
  end if;
  if v_action is null or v_action not in ('approve','reject','execute') or (v_action<>'execute' and v_role<>'owner') then raise exception using errcode='42501',message='owner_required'; end if;
  begin v_id:=(p_request->>'id')::uuid; exception when others then raise exception using errcode='22023',message='invalid_adjustment_decision'; end;
  v_reason:=btrim(coalesce(p_request->>'reason',''));
  if v_id is null or length(v_reason)<5 or length(v_reason)>1000 or (v_action in ('approve','execute') and p_request->'confirmed' is distinct from 'true'::jsonb) then raise exception using errcode='22023',message='invalid_adjustment_decision'; end if;
  select reservation_id into v_reservation_id from public.payment_adjustments where id=v_id;
  if not found then raise exception using errcode='P0002',message='adjustment_not_found'; end if;
  select * into v_booking from public.reservations where id=v_reservation_id for update;
  select * into v_adjustment from public.payment_adjustments where id=v_id for update;
  if v_action='execute' then
    v_method:=p_request->>'refundMethod';v_reference:=btrim(coalesce(p_request->>'reference',''));
    if v_adjustment.kind<>'refund' or v_adjustment.workflow_version<>2 then raise exception using errcode='P0001',message='refund_authorization_required'; end if;
    if v_method is null or v_method not in ('cash','transfer','terminal') or length(v_reference)>120 or v_reference~'[[:cntrl:]]' or (v_method<>'cash' and length(v_reference)<3) then raise exception using errcode='22023',message='invalid_adjustment_execution'; end if;
    if v_adjustment.status='approved' then
      if v_adjustment.executed_by=v_actor and v_adjustment.refund_method=v_method and coalesce(v_adjustment.external_reference,'')=v_reference and v_adjustment.execution_reason=v_reason then return v_id; end if;
      raise exception using errcode='P0001',message='adjustment_retry_changed';
    end if;
    if v_adjustment.status<>'authorized' then raise exception using errcode='P0001',message='refund_authorization_required'; end if;
  elsif v_adjustment.status<>'pending' and not (v_action='reject' and v_adjustment.status='authorized') then
    if (v_action='approve' and v_adjustment.status in ('approved','authorized')) or (v_action='reject' and v_adjustment.status='rejected') then return v_adjustment.id; end if;
    raise exception using errcode='P0001',message='adjustment_already_resolved';
  end if;
  if v_action='reject' then
    if v_adjustment.status='authorized' and p_request->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='invalid_adjustment_decision'; end if;
    update public.payment_adjustments set status='rejected',decided_by=v_actor,decided_at=now(),decision_reason=v_reason where id=v_id;
    return v_id;
  end if;
  select * into v_payment from public.payments where id=v_adjustment.payment_id for update;
  if v_payment.direction<>'payment' or v_payment.status<>'completed' then raise exception using errcode='P0001',message='completed_payment_required'; end if;
  select coalesce(sum(amount),0) into v_used from public.payment_adjustments where payment_id=v_adjustment.payment_id and status='approved';
  select coalesce(sum(case when direction='refund' then -amount else amount end),0) into v_net_paid from public.payments where reservation_id=v_reservation_id and status='completed';
  select coalesce(sum(amount),0) into v_reserved from public.payment_adjustments where reservation_id=v_reservation_id and id<>v_id and status in ('pending','authorized');
  if v_adjustment.amount>least(v_payment.amount-v_used,v_net_paid-v_reserved) then raise exception using errcode='P0001',message='adjustment_exceeds_available'; end if;
  if v_action='approve' and v_adjustment.kind='refund' and v_adjustment.workflow_version=2 then
    update public.payment_adjustments set status='authorized',decided_by=v_actor,decided_at=now(),decision_reason=v_reason where id=v_id;
    return v_id;
  end if;
  v_payment_method:=case when v_adjustment.kind='correction' then v_payment.method when coalesce(v_method,v_adjustment.refund_method)='cash' then 'cash'::public.payment_method when coalesce(v_method,v_adjustment.refund_method)='transfer' then 'bank_transfer'::public.payment_method else 'card_terminal'::public.payment_method end;
  insert into public.payments(reservation_id,direction,status,method,amount,external_reference,notes,recorded_by,completed_at,metadata,receipt_snapshot)
    values(v_reservation_id,'refund','completed',v_payment_method,v_adjustment.amount,case when v_action='execute' then nullif(v_reference,'') else v_adjustment.external_reference end,
      case when v_adjustment.kind='correction' then 'Correction comptable : ' else 'Remboursement client : ' end||v_adjustment.reason,v_actor,now(),
      jsonb_build_object('adjustmentRequestId',v_adjustment.id,'sourcePaymentId',v_adjustment.payment_id,'adjustmentKind',v_adjustment.kind,'requestedBy',v_adjustment.requested_by,'evidence',v_adjustment.evidence,'decisionReason',case when v_action='execute' then v_adjustment.decision_reason else v_reason end,'executionReason',case when v_action='execute' then v_reason else null end),
      jsonb_build_object('booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'total_amount',v_booking.total_amount,'paidDh',v_net_paid-v_adjustment.amount,'adjustmentKind',v_adjustment.kind,'reason',v_adjustment.reason,
        'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id))) returning id into v_result;
  update public.payment_adjustments set status='approved',decided_by=case when v_action='execute' then decided_by else v_actor end,decided_at=case when v_action='execute' then decided_at else now() end,decision_reason=case when v_action='execute' then decision_reason else v_reason end,resulting_payment_id=v_result,refund_method=case when v_action='execute' then v_method else refund_method end,external_reference=case when v_action='execute' then nullif(v_reference,'') else external_reference end,executed_by=case when v_action='execute' then v_actor else executed_by end,executed_at=case when v_action='execute' then now() else executed_at end,execution_reason=case when v_action='execute' then v_reason else execution_reason end where id=v_id;
  return v_id;
end; $$;
revoke all on function public.manage_payment_adjustment(jsonb) from public,anon;
grant execute on function public.manage_payment_adjustment(jsonb) to authenticated;
-- New application fails closed on old schemas instead of invoking retrospective refund approval.
create function public.manage_payment_adjustment_v2(p_request jsonb) returns uuid language sql security definer set search_path='' as $$ select public.manage_payment_adjustment(p_request) $$;
revoke all on function public.manage_payment_adjustment_v2(jsonb) from public,anon;
grant execute on function public.manage_payment_adjustment_v2(jsonb) to authenticated;
