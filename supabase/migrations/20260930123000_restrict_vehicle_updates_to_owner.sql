drop policy if exists "staff can update vehicles"
on public.vehicles;

drop policy if exists "owner can update vehicles"
on public.vehicles;

create policy "owner can update vehicles"
on public.vehicles
for update
to authenticated
using (public.is_owner())
with check (public.is_owner());
