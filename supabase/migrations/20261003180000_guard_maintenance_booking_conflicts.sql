-- Coordinate maintenance blocks with booking/confirmation locks, including pending paid holds.
create or replace function public.check_vehicle_block_booking_conflicts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.vehicle_id::text,0));
  if exists (
    select 1 from public.reservations r
    where r.vehicle_id=new.vehicle_id
      and r.status in ('confirmed','in_progress')
      and r.pickup_at<new.ends_at and r.return_at>new.starts_at
  ) or exists (
    select 1 from public.reservation_holds h
    where h.vehicle_id=new.vehicle_id and h.released_at is null and h.expires_at>now()
      and h.starts_at<new.ends_at and h.ends_at>new.starts_at
  ) then
    raise exception using errcode='P0001',message='vehicle_block_booking_conflict';
  end if;
  return new;
end;
$$;
revoke all on function public.check_vehicle_block_booking_conflicts() from public;
drop trigger if exists vehicle_block_booking_conflicts on public.vehicle_blocks;
create trigger vehicle_block_booking_conflicts before insert or update of vehicle_id,starts_at,ends_at
on public.vehicle_blocks for each row execute function public.check_vehicle_block_booking_conflicts();
