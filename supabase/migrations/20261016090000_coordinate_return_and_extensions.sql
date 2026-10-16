begin;
-- A durable, non-expiring intent, not a claim that the private inspection saved.
-- A failed private-store save retries the SAME dossier; never unlock on timeout.
create table public.rental_return_fences (
 reservation_id uuid primary key references public.reservations(id),
 inspection_id uuid not null unique,
 baseline jsonb not null,
 started_by uuid not null references public.profiles(id),
 started_at timestamptz not null default now()
);
alter table public.rental_return_fences enable row level security;
revoke all on public.rental_return_fences from public,anon,authenticated,service_role;
grant select on public.rental_return_fences to service_role;

create function public.reserve_rental_return(p_actor uuid,p_reservation uuid,p_inspection uuid,p_expected jsonb,p_action text default 'reserve')
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.reservations%rowtype; f public.rental_return_fences%rowtype; snapshot jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception using errcode='42501',message='server_required'; end if;
 perform 1 from public.profiles where id=p_actor and is_active and role in ('owner','receptionist') for share;
 if not found then raise exception using errcode='42501',message='staff_required'; end if;
 if p_inspection is null then raise exception using errcode='22023',message='invalid_return'; end if;
 select * into b from public.reservations where id=p_reservation for update;
 if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
 select * into f from public.rental_return_fences where reservation_id=b.id;
 if p_action='check_delete' then
  if f.inspection_id=p_inspection then raise exception using errcode='P0001',message='return_reserved'; end if;
  return '{}'::jsonb;
 end if;
 if p_action is distinct from 'reserve' then raise exception using errcode='22023',message='invalid_return'; end if;
 if b.status not in ('in_progress','completed') then raise exception using errcode='P0001',message='return_not_started'; end if;
 snapshot:=jsonb_build_object('vehicleId',b.vehicle_id,'pickupAt',b.pickup_at,'returnAt',b.return_at,'totalAmount',b.total_amount);
 -- Compare typed dates, not equivalent timestamp spellings from different clients.
 if p_expected is null or (p_expected->>'vehicleId')::uuid is distinct from b.vehicle_id
  or (p_expected->>'pickupAt')::timestamptz is distinct from b.pickup_at
  or (p_expected->>'returnAt')::timestamptz is distinct from b.return_at
  or (p_expected->>'totalAmount')::numeric is distinct from b.total_amount then
  raise exception using errcode='P0001',message='return_reservation_changed'; end if;
 if f.reservation_id is not null then
  if f.inspection_id<>p_inspection or f.baseline<>snapshot then raise exception using errcode='P0001',message='return_reserved'; end if;
  return to_jsonb(f); -- lost-response/private-store-failure retry
 end if;
 if exists(select 1 from public.signed_rental_extensions where reservation_id=b.id and status='awaiting_signature' and expires_at>now()) then
  raise exception using errcode='P0001',message='return_extension_pending'; end if;
 insert into public.rental_return_fences(reservation_id,inspection_id,baseline,started_by)
 values(b.id,p_inspection,snapshot,p_actor) returning * into f;
 insert into public.audit_logs(table_name,record_id,action,new_data,changed_by)
 values('reservations',b.id,'RETURN_VALIDATION_STARTED',jsonb_build_object('inspectionId',p_inspection),p_actor);
 return to_jsonb(f);
end; $$;
revoke all on function public.reserve_rental_return(uuid,uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.reserve_rental_return(uuid,uuid,uuid,jsonb,text) to service_role;

create function public.guard_extension_after_return() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status in ('awaiting_signature','signed') then
  perform 1 from public.reservations where id=new.reservation_id for update;
  if exists(select 1 from public.rental_return_fences where reservation_id=new.reservation_id) then
   raise exception using errcode='P0001',message='extension_return_started'; end if;
 end if;
 return new;
end; $$;
revoke all on function public.guard_extension_after_return() from public,anon,authenticated,service_role;
create trigger signed_extensions_return_guard before insert or update on public.signed_rental_extensions
for each row execute function public.guard_extension_after_return();

-- The extension RPC updates booking dates before its document. Guard both writes;
-- the shared reservation row lock serializes against reserve_rental_return.
create function public.guard_rental_after_return() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if row(new.vehicle_id,new.customer_id,new.pickup_at,new.return_at,new.total_amount,new.daily_rate_locked,new.selected_options,new.partner_operation_id)
  is distinct from row(old.vehicle_id,old.customer_id,old.pickup_at,old.return_at,old.total_amount,old.daily_rate_locked,old.selected_options,old.partner_operation_id)
  and exists(select 1 from public.rental_return_fences where reservation_id=old.id) then
  raise exception using errcode='P0001',message='extension_return_started'; end if;
 return new;
end; $$;
revoke all on function public.guard_rental_after_return() from public,anon,authenticated,service_role;
create trigger reservations_return_fence_guard before update on public.reservations
for each row execute function public.guard_rental_after_return();
commit;
