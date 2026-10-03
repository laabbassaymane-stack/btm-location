-- Separate guarantee ledger: never part of rental-payment balances.
alter table public.reservations add column franchise_assurance_amount numeric(12,2);
update public.reservations r set franchise_assurance_amount=coalesce(
  case when jsonb_typeof(r.pricing_snapshot->'securityDepositDh')='number' then greatest((r.pricing_snapshot->>'securityDepositDh')::numeric,0) end,
  (select security_deposit from public.vehicles where id=r.vehicle_id),0);
alter table public.reservations alter column franchise_assurance_amount set not null;
alter table public.reservations add constraint franchise_assurance_nonnegative check(franchise_assurance_amount>=0);

create table public.guarantee_entries(
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references public.reservations(id) on delete restrict,
  request_key uuid not null unique, request jsonb not null,
  kind text not null check(kind in ('collection','return','deduction')),
  status text not null check(status in ('pending','completed','failed')),
  amount numeric(12,2) not null check(amount>0), method text not null check(method in ('cash','transfer','terminal','deduction')),
  reference text, reason text not null, recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(), verified_at timestamptz, receipt_snapshot jsonb
);
create unique index guarantee_bank_reference_unique on public.guarantee_entries(method,lower(reference)) where method in ('transfer','terminal') and status in ('pending','completed');
create index guarantee_reservation_idx on public.guarantee_entries(reservation_id);
create table public.guarantee_deductions(
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references public.reservations(id) on delete restrict,
  request_key uuid not null unique, request jsonb not null, amount numeric(12,2) not null check(amount>0),
  reason text not null, evidence text not null, status text not null default 'pending' check(status in ('pending','approved','rejected')),
  requested_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id), decided_at timestamptz, decision_reason text
);
alter table public.guarantee_entries enable row level security;
alter table public.guarantee_deductions enable row level security;
create policy guarantee_staff_read on public.guarantee_entries for select to authenticated using(public.is_active_staff());
create policy guarantee_deductions_staff_read on public.guarantee_deductions for select to authenticated using(public.is_active_staff());
grant select on public.guarantee_entries,public.guarantee_deductions to authenticated;
grant all on public.guarantee_entries,public.guarantee_deductions to service_role;
revoke insert,update,delete on public.guarantee_entries,public.guarantee_deductions from anon,authenticated;
create trigger guarantee_entries_audit after insert or update or delete on public.guarantee_entries for each row execute function public.audit_record_change();
create trigger guarantee_deductions_audit after insert or update or delete on public.guarantee_deductions for each row execute function public.audit_record_change();

create function public.guard_franchise_assurance()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_held numeric;
begin
  if tg_op='INSERT' then
    select security_deposit into new.franchise_assurance_amount from public.vehicles where id=new.vehicle_id for share;
    if new.status='in_progress' then raise exception using errcode='P0001',message='franchise_assurance_required'; end if;
    return new;
  end if;
  if new.franchise_assurance_amount is distinct from old.franchise_assurance_amount then raise exception using errcode='P0001',message='guarantee_amount_locked'; end if;
  if new.status='in_progress' and old.status<>'in_progress' then
    if new.franchise_assurance_amount<=0 then raise exception using errcode='P0001',message='franchise_assurance_not_configured'; end if;
    select coalesce(sum(case when kind='collection' then amount else -amount end),0) into v_held from public.guarantee_entries where reservation_id=new.id and status='completed';
    if v_held<new.franchise_assurance_amount then raise exception using errcode='P0001',message='franchise_assurance_required'; end if;
  end if;
  return new;
end; $$;
revoke all on function public.guard_franchise_assurance() from public,anon,authenticated;
create trigger reservations_franchise_assurance_guard before insert or update on public.reservations for each row execute function public.guard_franchise_assurance();

create function public.manage_franchise_assurance(p_request jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_role public.staff_role; v_booking public.reservations%rowtype;
  v_entry public.guarantee_entries%rowtype; v_deduction public.guarantee_deductions%rowtype;
  v_key uuid:=(p_request->>'requestKey')::uuid; v_id uuid:=(p_request->>'reservationId')::uuid;
  v_action text:=p_request->>'action'; v_target uuid:=nullif(p_request->>'targetId','')::uuid;
  v_amount numeric:=(p_request->>'amountDh')::numeric; v_method text:=p_request->>'method';
  v_reference text:=btrim(coalesce(p_request->>'reference','')); v_reason text:=btrim(coalesce(p_request->>'reason',''));
  v_evidence text:=btrim(coalesce(p_request->>'evidence','')); v_held numeric; v_received numeric; v_pending numeric; v_reserved numeric;
  v_snapshot jsonb; v_result uuid;
begin
  select role into v_role from public.profiles where id=v_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
  if v_key is null or v_id is null or v_action is null or v_action not in ('collect','return','verify','refuse','request_deduction','approve_deduction','reject_deduction')
    or length(v_reason)<5 or length(v_reason)>1000 or length(v_reference)>120 or length(v_evidence)>2000 then raise exception using errcode='22023',message='invalid_guarantee_request'; end if;
  if v_action in ('approve_deduction','reject_deduction') and v_role<>'owner' then raise exception using errcode='42501',message='owner_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_key::text,0));
  select * into v_entry from public.guarantee_entries where request_key=v_key;
  if found then
    if v_entry.recorded_by<>v_actor or v_entry.request<>p_request then raise exception using errcode='P0001',message='guarantee_retry_changed'; end if;
    return v_entry.id;
  end if;
  select * into v_deduction from public.guarantee_deductions where request_key=v_key;
  if found then
    if v_deduction.requested_by<>v_actor or v_deduction.request<>p_request then raise exception using errcode='P0001',message='guarantee_retry_changed'; end if;
    return coalesce(v_result,v_deduction.id);
  end if;
  select * into v_booking from public.reservations where id=v_id for update;
  if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
  select coalesce(sum(amount) filter(where kind='collection'),0),coalesce(sum(case when kind='collection' then amount else -amount end),0)
    into v_received,v_held from public.guarantee_entries where reservation_id=v_id and status='completed';
  select coalesce(sum(amount),0) into v_pending from public.guarantee_entries where reservation_id=v_id and kind='collection' and status='pending';
  select coalesce(sum(amount),0) into v_reserved from public.guarantee_deductions where reservation_id=v_id and status='pending';
  v_snapshot:=jsonb_build_object('booking_reference',v_booking.booking_reference,'pickup_at',v_booking.pickup_at,'return_at',v_booking.return_at,'requiredDh',v_booking.franchise_assurance_amount,
    'customer',(select jsonb_build_object('full_name',full_name) from public.customers where id=v_booking.customer_id),'vehicle',(select jsonb_build_object('brand',brand,'model',model) from public.vehicles where id=v_booking.vehicle_id));
  if v_action in ('verify','refuse') then
    select * into v_entry from public.guarantee_entries where id=v_target and reservation_id=v_id for update;
    if not found then raise exception using errcode='P0002',message='guarantee_entry_not_found'; end if;
    if v_entry.kind<>'collection' or v_entry.method<>'transfer' then raise exception using errcode='42501',message='pending_guarantee_transfer_only'; end if;
    if v_entry.status<>'pending' then
      if (v_action='verify' and v_entry.status='completed') or (v_action='refuse' and v_entry.status='failed') then return v_entry.id; end if;
      raise exception using errcode='P0001',message='guarantee_already_resolved';
    end if;
    if v_action='verify' and (v_booking.status not in ('pending','confirmed') or v_received+v_entry.amount>v_booking.franchise_assurance_amount) then raise exception using errcode='P0001',message='guarantee_collection_blocked'; end if;
    update public.guarantee_entries set status=case when v_action='verify' then 'completed' else 'failed' end,verified_at=now(),receipt_snapshot=case when v_action='verify' then v_snapshot||jsonb_build_object('heldDh',v_held+v_entry.amount) end where id=v_entry.id;
    insert into public.audit_logs(table_name,record_id,action,changed_by,new_data) values('guarantee_entries',v_entry.id,upper('GUARANTEE_'||v_action),v_actor,jsonb_build_object('reason',v_reason));
    return v_entry.id;
  end if;
  if v_action in ('approve_deduction','reject_deduction') then
    select * into v_deduction from public.guarantee_deductions where id=v_target and reservation_id=v_id for update;
    if not found then raise exception using errcode='P0002',message='deduction_not_found'; end if;
    if v_deduction.status<>'pending' then
      if (v_action='approve_deduction' and v_deduction.status='approved') or (v_action='reject_deduction' and v_deduction.status='rejected') then return v_deduction.id; end if;
      raise exception using errcode='P0001',message='deduction_already_resolved';
    end if;
    if v_action='approve_deduction' then
      if v_booking.status not in ('completed','cancelled') or v_deduction.amount>v_held then raise exception using errcode='P0001',message='deduction_exceeds_held'; end if;
      insert into public.guarantee_entries(reservation_id,request_key,request,kind,status,amount,method,reference,reason,recorded_by,verified_at,receipt_snapshot)
      values(v_id,v_key,p_request,'deduction','completed',v_deduction.amount,'deduction',v_deduction.id::text,v_reason,v_actor,now(),v_snapshot||jsonb_build_object('heldDh',v_held-v_deduction.amount)) returning id into v_result;
    end if;
    update public.guarantee_deductions set status=case when v_action='approve_deduction' then 'approved' else 'rejected' end,decided_by=v_actor,decided_at=now(),decision_reason=v_reason where id=v_deduction.id;
    return coalesce(v_result,v_deduction.id);
  end if;
  if v_amount is null or v_amount<=0 or v_amount>9999999999.99 or v_amount<>round(v_amount,2) then raise exception using errcode='22023',message='invalid_guarantee_amount'; end if;
  if v_action='request_deduction' then
    if v_booking.status not in ('completed','cancelled') or v_amount>v_held-v_reserved or length(v_evidence)<5 then raise exception using errcode='P0001',message='deduction_requires_evidence_and_held_funds'; end if;
    insert into public.guarantee_deductions(reservation_id,request_key,request,amount,reason,evidence,requested_by) values(v_id,v_key,p_request,v_amount,v_reason,v_evidence,v_actor) returning id into v_result;
    return v_result;
  end if;
  if v_method is null or v_method not in ('cash','transfer','terminal') or (v_method<>'cash' and length(v_reference)<3) then raise exception using errcode='22023',message='guarantee_method_reference_required'; end if;
  if v_action='collect' then
    if v_booking.status not in ('pending','confirmed') or v_amount>v_booking.franchise_assurance_amount-v_received-v_pending then raise exception using errcode='P0001',message='guarantee_collection_blocked'; end if;
  elsif v_action='return' then
    if v_booking.status not in ('completed','cancelled') or v_reserved>0 or v_pending>0 or v_amount<>v_held then raise exception using errcode='P0001',message='guarantee_return_blocked'; end if;
    if v_method='terminal' then raise exception using errcode='22023',message='guarantee_return_method_invalid'; end if;
  end if;
  insert into public.guarantee_entries(reservation_id,request_key,request,kind,status,amount,method,reference,reason,recorded_by,verified_at,receipt_snapshot)
  values(v_id,v_key,p_request,case when v_action='collect' then 'collection' else 'return' end,
    case when v_action='collect' and v_method='transfer' then 'pending' else 'completed' end,v_amount,v_method,nullif(v_reference,''),v_reason,v_actor,
    case when v_action='collect' and v_method='transfer' then null else now() end,
    case when v_action='collect' and v_method='transfer' then null else v_snapshot||jsonb_build_object('heldDh',v_held+case when v_action='collect' then v_amount else -v_amount end) end) returning id into v_result;
  return v_result;
end; $$;
revoke all on function public.manage_franchise_assurance(jsonb) from public,anon;
grant execute on function public.manage_franchise_assurance(jsonb) to authenticated;
