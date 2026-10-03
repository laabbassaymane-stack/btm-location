-- Existing amendment migration is already applied: harden additively.
-- Ordinary editing must never substitute a vehicle. A future replacement
-- workflow needs its own authorization, consent and document process.
create function public.prevent_ordinary_vehicle_replacement()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception using errcode='P0001',message='vehicle_replacement_required';
  return new;
end; $$;
revoke all on function public.prevent_ordinary_vehicle_replacement() from public,anon,authenticated;

create trigger reservations_require_vehicle_replacement_workflow
before update of vehicle_id on public.reservations
for each row when (old.vehicle_id is distinct from new.vehicle_id)
execute function public.prevent_ordinary_vehicle_replacement();
