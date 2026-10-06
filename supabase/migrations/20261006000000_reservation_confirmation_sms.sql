-- Queue one confirmation SMS in the same transaction as the reservation status.
-- No existing reservation is backfilled and no message is sent by this migration.
create table public.reservation_sms_notifications (
 id uuid primary key default gen_random_uuid(),
 reservation_id uuid not null references public.reservations(id),
 event text not null default 'reservation_confirmed' check(event='reservation_confirmed'),
 status text not null default 'pending' check(status in ('pending','processing','accepted','failed','unknown','skipped')),
 phone text not null,
 payload jsonb not null,
 created_at timestamptz not null default now(),
 claimed_at timestamptz,
 processed_at timestamptz,
 provider_id text,
 error_code text,
 unique(reservation_id,event)
);
alter table public.reservation_sms_notifications enable row level security;
revoke all on public.reservation_sms_notifications from anon,authenticated;
grant select on public.reservation_sms_notifications to authenticated;
create policy sms_owner_read on public.reservation_sms_notifications for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='owner' and p.is_active)
);
grant all on public.reservation_sms_notifications to service_role;
create index reservation_sms_pending on public.reservation_sms_notifications(created_at,id) where status='pending';
create function public.queue_reservation_confirmation_sms() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='confirmed' and (tg_op='INSERT' or old.status is distinct from new.status) then
  insert into public.reservation_sms_notifications(reservation_id,phone,payload)
  select new.id,c.phone,jsonb_build_object('reference',new.booking_reference,'pickupAt',new.pickup_at,'returnAt',new.return_at)
  from public.customers c where c.id=new.customer_id
  on conflict(reservation_id,event) do nothing;
 end if;
 return new;
end; $$;
revoke all on function public.queue_reservation_confirmation_sms() from public,anon,authenticated;
create trigger reservation_confirmation_sms after insert or update of status on public.reservations for each row execute function public.queue_reservation_confirmation_sms();
create function public.claim_reservation_confirmation_sms(p_limit integer default 10)
returns setof public.reservation_sms_notifications language plpgsql security definer set search_path='' as $$
begin
 -- A crash or uncertain network response must never automatically resend a SMS.
 update public.reservation_sms_notifications n set status='unknown',error_code='processing_interrupted',processed_at=now()
 where n.status='processing' and n.claimed_at<now()-interval '5 minutes';
 update public.reservation_sms_notifications n set status='skipped',error_code='reservation_closed',processed_at=now()
 where n.status='pending' and exists(select 1 from public.reservations r where r.id=n.reservation_id and r.status in ('cancelled','completed'));
 return query
 with candidates as (
  select n.id from public.reservation_sms_notifications n where n.status='pending'
  order by n.created_at,n.id limit greatest(1,least(coalesce(p_limit,10),20)) for update skip locked
 )
 update public.reservation_sms_notifications n set status='processing',claimed_at=now()
 from candidates c where c.id=n.id returning n.*;
end; $$;
revoke all on function public.claim_reservation_confirmation_sms(integer) from public,anon,authenticated;
grant execute on function public.claim_reservation_confirmation_sms(integer) to service_role;
