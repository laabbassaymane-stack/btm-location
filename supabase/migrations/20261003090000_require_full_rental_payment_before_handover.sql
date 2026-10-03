-- Additive handover rule. Already-applied migrations remain unchanged.
-- Reservation updates use the same row lock as collection, bank verification
-- and refunds. Only completed payments count; completed refunds subtract.
create function public.guard_rental_payment_before_handover()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_paid numeric;
begin
  if new.status='in_progress' and (tg_op='INSERT' or old.status is distinct from 'in_progress') then
    select coalesce(sum(case when direction='refund' then -amount else amount end),0)
      into v_paid from public.payments
      where reservation_id=new.id and status='completed';
    if v_paid<new.total_amount then
      raise exception using errcode='P0001',message='rental_balance_required';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.guard_rental_payment_before_handover() from public,anon,authenticated;
create trigger reservations_rental_payment_guard before insert or update on public.reservations
  for each row execute function public.guard_rental_payment_before_handover();
