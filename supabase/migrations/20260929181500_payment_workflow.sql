-- Provider-neutral reservation holds and online-payment metadata.
-- Public booking writes remain server-only; no anonymous table policy is added.

alter table public.reservations
  add column public_token uuid not null default gen_random_uuid(),
  add column payment_mode text,
  add column hold_expires_at timestamptz,
  add column delivery_address text,
  add column flight_number text,
  add column locale text not null default 'fr',
  add column selected_options jsonb not null default '[]'::jsonb,
  add column pricing_snapshot jsonb not null default '{}'::jsonb;

alter table public.reservations
  add constraint reservations_public_token_key unique (public_token),
  add constraint reservations_payment_mode_valid
    check (payment_mode is null or payment_mode in ('deposit', 'full')),
  add constraint reservations_locale_valid
    check (locale in ('fr', 'en', 'ar')),
  add constraint reservations_selected_options_array
    check (jsonb_typeof(selected_options) = 'array'),
  add constraint reservations_pricing_snapshot_object
    check (jsonb_typeof(pricing_snapshot) = 'object');

create index reservations_hold_expires_at_idx
  on public.reservations (hold_expires_at)
  where hold_expires_at is not null;

alter table public.payments
  add column provider text,
  add column provider_status text,
  add column idempotency_key text,
  add column checkout_expires_at timestamptz,
  add column completed_at timestamptz,
  add column metadata jsonb not null default '{}'::jsonb;

alter table public.payments
  add constraint payments_provider_not_blank
    check (provider is null or length(btrim(provider)) > 0),
  add constraint payments_idempotency_key_not_blank
    check (
      idempotency_key is null or length(btrim(idempotency_key)) > 0
    ),
  add constraint payments_metadata_object
    check (jsonb_typeof(metadata) = 'object');

create unique index payments_idempotency_key_key
  on public.payments (idempotency_key)
  where idempotency_key is not null;

create unique index payments_provider_external_reference_key
  on public.payments (provider, external_reference)
  where provider is not null and external_reference is not null;

create table public.reservation_holds (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique
    references public.reservations(id) on delete cascade,
  vehicle_id uuid not null
    references public.vehicles(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  expires_at timestamptz not null,
  released_at timestamptz,
  release_reason text,
  created_at timestamptz not null default now(),

  constraint reservation_hold_dates_valid
    check (ends_at > starts_at),
  constraint reservation_hold_expiry_valid
    check (expires_at > created_at),
  constraint reservation_holds_no_active_overlap
    exclude using gist (
      vehicle_id with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    )
    where (released_at is null)
);

create index reservation_holds_vehicle_id_idx
  on public.reservation_holds (vehicle_id);

create index reservation_holds_expiry_idx
  on public.reservation_holds (expires_at)
  where released_at is null;

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null
    references public.payments(id) on delete cascade,
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  processing_status text not null default 'received',
  payload jsonb not null default '{}'::jsonb,
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,

  constraint payment_events_provider_not_blank
    check (length(btrim(provider)) > 0),
  constraint payment_events_provider_event_id_not_blank
    check (length(btrim(provider_event_id)) > 0),
  constraint payment_events_type_not_blank
    check (length(btrim(event_type)) > 0),
  constraint payment_events_status_valid
    check (
      processing_status in ('received', 'processed', 'ignored', 'failed')
    ),
  constraint payment_events_payload_object
    check (jsonb_typeof(payload) = 'object'),
  constraint payment_events_provider_event_key
    unique (provider, provider_event_id)
);

create index payment_events_payment_id_idx
  on public.payment_events (payment_id);

create or replace function public.release_reservation_hold_on_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in (
    'confirmed'::public.reservation_status,
    'in_progress'::public.reservation_status,
    'completed'::public.reservation_status,
    'cancelled'::public.reservation_status
  ) then
    update public.reservation_holds
    set
      released_at = coalesce(released_at, now()),
      release_reason = coalesce(
        release_reason,
        'reservation_' || new.status::text
      )
    where reservation_id = new.id
      and released_at is null;
  end if;

  return new;
end;
$$;

revoke all on function public.release_reservation_hold_on_status()
from public;

create trigger reservations_release_hold_on_status
after insert or update on public.reservations
for each row execute function public.release_reservation_hold_on_status();

alter table public.reservation_holds enable row level security;
alter table public.payment_events enable row level security;

create policy "staff can manage reservation holds"
on public.reservation_holds
for all
to authenticated
using (public.is_active_staff())
with check (public.is_active_staff());

create policy "owner can view payment events"
on public.payment_events
for select
to authenticated
using (public.is_owner());

grant select, insert, update, delete
on public.reservation_holds
to authenticated;

grant select
on public.payment_events
to authenticated;
