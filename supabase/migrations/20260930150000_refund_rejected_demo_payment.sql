-- Rejecting a still-pending request must not leave a completed demo charge.
-- A future real provider adapter will replace this simulated refund record.

create or replace function public.refund_demo_payment_on_rejection()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_net_paid numeric(12, 2);
begin
  if old.status = 'pending'::public.reservation_status
    and new.status = 'cancelled'::public.reservation_status then
    select coalesce(sum(
      case
        when direction = 'refund'::public.payment_direction then -amount
        else amount
      end
    ), 0)
    into v_net_paid
    from public.payments
    where reservation_id = new.id
      and status = 'completed'::public.payment_status
      and provider = 'demo';

    if v_net_paid > 0 then
      insert into public.payments (
        reservation_id,
        direction,
        status,
        method,
        amount,
        external_reference,
        provider,
        provider_status,
        idempotency_key,
        completed_at,
        notes,
        metadata
      ) values (
        new.id,
        'refund'::public.payment_direction,
        'completed'::public.payment_status,
        'online'::public.payment_method,
        v_net_paid,
        'DEMO-REFUND-' || new.id::text,
        'demo',
        'refunded',
        'demo-refund-' || new.id::text,
        now(),
        'Remboursement simulé après rejet par l’agence.',
        jsonb_build_object(
          'simulated', true,
          'reason', 'agency_rejection'
        )
      )
      on conflict (idempotency_key) where idempotency_key is not null
      do nothing;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.refund_demo_payment_on_rejection()
from public;

create trigger reservations_refund_demo_payment_on_rejection
after update of status on public.reservations
for each row execute function public.refund_demo_payment_on_rejection();
