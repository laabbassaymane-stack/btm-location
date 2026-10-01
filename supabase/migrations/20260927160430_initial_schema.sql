create extension if not exists btree_gist with schema extensions;

-- Roles and statuses

create type public.staff_role as enum (
  'owner',
  'receptionist'
);

create type public.vehicle_status as enum (
  'active',
  'maintenance',
  'inactive'
);

create type public.transmission_type as enum (
  'manual',
  'automatic'
);

create type public.fuel_type as enum (
  'gasoline',
  'diesel',
  'hybrid',
  'electric'
);

create type public.customer_status as enum (
  'normal',
  'trusted',
  'watchlist',
  'blocked'
);

create type public.reservation_status as enum (
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled'
);

create type public.booking_channel as enum (
  'website',
  'whatsapp',
  'phone',
  'in_person'
);

create type public.payment_direction as enum (
  'payment',
  'refund'
);

create type public.payment_status as enum (
  'pending',
  'completed',
  'failed',
  'cancelled'
);

create type public.payment_method as enum (
  'cash',
  'bank_transfer',
  'card_terminal',
  'online'
);

-- Staff accounts

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.staff_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Vehicles

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  registration_number text not null unique,
  category text not null,
  transmission public.transmission_type not null,
  fuel public.fuel_type not null,
  seats smallint not null check (seats between 1 and 9),
  production_year smallint,
  color text,
  daily_rate numeric(12, 2) not null check (daily_rate >= 0),
  description_fr text,
  description_en text,
  image_url text,
  status public.vehicle_status not null default 'active',
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Customers: information only, no uploaded documents

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  whatsapp_phone text,
  email text,
  national_id_number text,
  driving_license_number text,
  status public.customer_status not null default 'normal',
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Reservations

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  booking_reference text not null unique default (
    'BTM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  ),
  customer_id uuid not null references public.customers(id),
  vehicle_id uuid not null references public.vehicles(id),
  pickup_at timestamptz not null,
  return_at timestamptz not null,
  pickup_location text not null,
  return_location text not null,
  channel public.booking_channel not null default 'website',
  status public.reservation_status not null default 'pending',
  daily_rate_locked numeric(12, 2) not null check (daily_rate_locked >= 0),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  required_advance numeric(12, 2) not null default 0 check (required_advance >= 0),
  customer_message text,
  internal_notes text,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint reservation_dates_valid check (return_at > pickup_at),
  constraint required_advance_valid check (required_advance <= total_amount),

  constraint reservations_no_confirmed_overlap
    exclude using gist (
      vehicle_id with =,
      tstzrange(pickup_at, return_at, '[)') with &&
    )
    where (
      status in (
        'confirmed'::public.reservation_status,
        'in_progress'::public.reservation_status
      )
    )
);

-- Payments

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  direction public.payment_direction not null default 'payment',
  status public.payment_status not null default 'completed',
  method public.payment_method not null,
  amount numeric(12, 2) not null check (amount > 0),
  external_reference text,
  notes text,
  received_at timestamptz not null default now(),
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Customer history and internal notes

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  reservation_id uuid references public.reservations(id) on delete set null,
  note text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Maintenance and manually blocked dates

create table public.vehicle_blocks (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),

  constraint vehicle_block_dates_valid check (ends_at > starts_at),

  constraint vehicle_blocks_no_overlap
    exclude using gist (
      vehicle_id with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    )
);

-- Audit history, especially for payment corrections

create table public.audit_logs (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id uuid not null,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now()
);

-- Useful indexes

create index reservations_customer_id_idx
  on public.reservations(customer_id);

create index reservations_vehicle_id_idx
  on public.reservations(vehicle_id);

create index reservations_status_idx
  on public.reservations(status);

create index reservations_dates_idx
  on public.reservations(pickup_at, return_at);

create index payments_reservation_id_idx
  on public.payments(reservation_id);

create index customer_notes_customer_id_idx
  on public.customer_notes(customer_id);

create index vehicle_blocks_vehicle_id_idx
  on public.vehicle_blocks(vehicle_id);

-- Automatically update updated_at

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger vehicles_set_updated_at
before update on public.vehicles
for each row execute function public.set_updated_at();

create trigger customers_set_updated_at
before update on public.customers
for each row execute function public.set_updated_at();

create trigger reservations_set_updated_at
before update on public.reservations
for each row execute function public.set_updated_at();

create trigger payments_set_updated_at
before update on public.payments
for each row execute function public.set_updated_at();

create trigger customer_notes_set_updated_at
before update on public.customer_notes
for each row execute function public.set_updated_at();

-- Record every payment creation, modification and deletion

create or replace function public.audit_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (
    table_name,
    record_id,
    action,
    old_data,
    new_data,
    changed_by
  )
  values (
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

create trigger payments_audit_log
after insert or update or delete on public.payments
for each row execute function public.audit_record_change();

-- Calculated paid and remaining amounts

create view public.reservation_financials
with (security_invoker = true)
as
select
  r.id as reservation_id,
  r.booking_reference,
  r.total_amount,
  coalesce(
    sum(
      case
        when p.status = 'completed' and p.direction = 'payment'
          then p.amount
        when p.status = 'completed' and p.direction = 'refund'
          then -p.amount
        else 0
      end
    ),
    0
  ) as paid_amount,
  greatest(
    r.total_amount - coalesce(
      sum(
        case
          when p.status = 'completed' and p.direction = 'payment'
            then p.amount
          when p.status = 'completed' and p.direction = 'refund'
            then -p.amount
          else 0
        end
      ),
      0
    ),
    0
  ) as remaining_amount
from public.reservations r
left join public.payments p on p.reservation_id = r.id
group by r.id;

-- Lock all tables until staff policies are added

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.customers enable row level security;
alter table public.reservations enable row level security;
alter table public.payments enable row level security;
alter table public.customer_notes enable row level security;
alter table public.vehicle_blocks enable row level security;
alter table public.audit_logs enable row level security;