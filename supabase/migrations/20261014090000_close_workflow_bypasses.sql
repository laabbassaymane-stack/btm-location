-- The application checks immutable documents in the separate operation store.
-- Only its trusted server credential may make handover/closure transitions.
begin;
create function public.require_server_rental_transition()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('in_progress','completed') and old.status is distinct from new.status
     and auth.role() is distinct from 'service_role' then
    raise exception using errcode='42501',message='server_readiness_required';
  end if;
  return new;
end; $$;
revoke all on function public.require_server_rental_transition() from public,anon,authenticated;
create trigger reservations_server_readiness_guard before update of status on public.reservations
for each row execute function public.require_server_rental_transition();

create function public.server_update_rental_status(p_actor uuid,p_reservation_id uuid,p_status public.reservation_status,p_internal_notes text)
returns table(reservation_id uuid) language plpgsql security definer set search_path='' as $$
declare v_sub text:=current_setting('request.jwt.claim.sub',true);
        v_claims text:=current_setting('request.jwt.claims',true);
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode='42501',message='server_required';
  end if;
  perform 1 from public.profiles where id=p_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
  if p_status not in ('in_progress','completed') or p_status is null then
    raise exception using errcode='22023',message='invalid_server_transition';
  end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p_actor,'role','service_role')::text,true);
  return query select * from public.staff_update_reservation(p_reservation_id,p_status,p_internal_notes);
  perform set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);
  perform set_config('request.jwt.claims',coalesce(v_claims,''),true);
end; $$;
revoke all on function public.server_update_rental_status(uuid,uuid,public.reservation_status,text) from public,anon,authenticated;
grant execute on function public.server_update_rental_status(uuid,uuid,public.reservation_status,text) to service_role;

-- Preserve the original ledger/idempotency implementations, privately.
alter function public.collect_staff_payment(jsonb) rename to collect_staff_payment_internal;
revoke all on function public.collect_staff_payment_internal(jsonb) from public,anon,authenticated,service_role;
create function public.collect_staff_payment(p_request jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if p_request->'confirmed' is distinct from 'true'::jsonb then
    raise exception using errcode='22023',message='receipt_confirmation_required';
  end if;
  return public.collect_staff_payment_internal(p_request-'confirmed');
end; $$;
revoke all on function public.collect_staff_payment(jsonb) from public,anon;
grant execute on function public.collect_staff_payment(jsonb) to authenticated;

alter function public.manage_franchise_assurance(jsonb) rename to manage_franchise_assurance_internal;
revoke all on function public.manage_franchise_assurance_internal(jsonb) from public,anon,authenticated,service_role;
create function public.manage_franchise_assurance(p_request jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if p_request->'confirmed' is distinct from 'true'::jsonb then
    raise exception using errcode='22023',message='receipt_confirmation_required';
  end if;
  return public.manage_franchise_assurance_internal(p_request-'confirmed');
end; $$;
revoke all on function public.manage_franchise_assurance(jsonb) from public,anon;
grant execute on function public.manage_franchise_assurance(jsonb) to authenticated;

-- Explicitly remove historical role grants; REVOKE FROM PUBLIC alone is insufficient.
revoke all on function public.finalize_demo_payment(uuid,uuid,text,text) from public,anon,authenticated,service_role;
commit;
