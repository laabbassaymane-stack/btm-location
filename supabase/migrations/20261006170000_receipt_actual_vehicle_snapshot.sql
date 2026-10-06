-- Freeze the publicly visible assigned vehicle into payment and guarantee receipts.
-- Partner identity/cost fields remain excluded.
create function public.freeze_receipt_actual_vehicle()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_actual jsonb;
begin
  if new.status='completed' and new.receipt_snapshot is not null then
    select actual_vehicle into v_actual from public.reservations where id=new.reservation_id;
    if jsonb_typeof(v_actual)='object' and nullif(btrim(v_actual->>'vehicleName'),'') is not null and nullif(btrim(v_actual->>'registration'),'') is not null then
      new.receipt_snapshot:=new.receipt_snapshot||jsonb_build_object('actual_vehicle',jsonb_build_object('vehicleName',v_actual->>'vehicleName','registration',v_actual->>'registration'));
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.freeze_receipt_actual_vehicle() from public,anon,authenticated;

create trigger payments_receipt_actual_vehicle before insert or update of status,receipt_snapshot on public.payments
for each row execute function public.freeze_receipt_actual_vehicle();
create trigger guarantee_receipt_actual_vehicle before insert or update of status,receipt_snapshot on public.guarantee_entries
for each row execute function public.freeze_receipt_actual_vehicle();

update public.payments p set receipt_snapshot=p.receipt_snapshot||jsonb_build_object('actual_vehicle',jsonb_build_object('vehicleName',r.actual_vehicle->>'vehicleName','registration',r.actual_vehicle->>'registration'))
from public.reservations r where p.reservation_id=r.id and p.receipt_snapshot is not null and jsonb_typeof(r.actual_vehicle)='object' and nullif(btrim(r.actual_vehicle->>'vehicleName'),'') is not null and nullif(btrim(r.actual_vehicle->>'registration'),'') is not null;
update public.guarantee_entries g set receipt_snapshot=g.receipt_snapshot||jsonb_build_object('actual_vehicle',jsonb_build_object('vehicleName',r.actual_vehicle->>'vehicleName','registration',r.actual_vehicle->>'registration'))
from public.reservations r where g.reservation_id=r.id and g.receipt_snapshot is not null and jsonb_typeof(r.actual_vehicle)='object' and nullif(btrim(r.actual_vehicle->>'vehicleName'),'') is not null and nullif(btrim(r.actual_vehicle->>'registration'),'') is not null;
