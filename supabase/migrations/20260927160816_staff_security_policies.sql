-- Helper functions used by RLS policies

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'owner'::public.staff_role
      and is_active = true
  );
$$;

revoke all on function public.is_active_staff() from public;
revoke all on function public.is_owner() from public;

grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.is_owner() to authenticated;

-- Profiles

create policy "staff can view profiles"
on public.profiles
for select
to authenticated
using (public.is_active_staff());

create policy "owner can create profiles"
on public.profiles
for insert
to authenticated
with check (public.is_owner());

create policy "owner can update profiles"
on public.profiles
for update
to authenticated
using (public.is_owner())
with check (public.is_owner());

create policy "owner can delete profiles"
on public.profiles
for delete
to authenticated
using (public.is_owner());

-- Vehicle catalogue

create policy "public can view active vehicles"
on public.vehicles
for select
to anon, authenticated
using (status = 'active'::public.vehicle_status);

create policy "staff can view all vehicles"
on public.vehicles
for select
to authenticated
using (public.is_active_staff());

create policy "owner can create vehicles"
on public.vehicles
for insert
to authenticated
with check (public.is_owner());

create policy "staff can update vehicles"
on public.vehicles
for update
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

create policy "owner can delete vehicles"
on public.vehicles
for delete
to authenticated
using (public.is_owner());

-- Only the owner can change vehicle prices

create or replace function public.protect_vehicle_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not public.is_owner()
     and new.daily_rate is distinct from old.daily_rate then
    raise exception 'Only the owner can modify vehicle prices';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_vehicle_price() from public;

create trigger vehicles_protect_price
before update of daily_rate on public.vehicles
for each row execute function public.protect_vehicle_price();

-- Customers

create policy "staff can manage customers"
on public.customers
for all
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

-- Reservations

create policy "staff can manage reservations"
on public.reservations
for all
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

-- Payments

create policy "staff can manage payments"
on public.payments
for all
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

-- Internal customer notes

create policy "staff can manage customer notes"
on public.customer_notes
for all
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

-- Vehicle blocked dates

create policy "staff can manage vehicle blocks"
on public.vehicle_blocks
for all
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

-- Only the owner sees payment audit history

create policy "owner can view audit logs"
on public.audit_logs
for select
to authenticated
using (public.is_owner());

-- Explicit API permissions; RLS still controls accessible rows

grant usage on schema public to anon, authenticated;

grant select on public.vehicles to anon;

grant select on public.profiles to authenticated;
grant insert, update, delete on public.profiles to authenticated;

grant select, insert, update, delete on public.vehicles to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.reservations to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select, insert, update, delete on public.customer_notes to authenticated;
grant select, insert, update, delete on public.vehicle_blocks to authenticated;

grant select on public.audit_logs to authenticated;
grant select on public.reservation_financials to authenticated;