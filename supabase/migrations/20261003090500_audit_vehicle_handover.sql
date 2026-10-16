-- Record the successful handover boundary without public tokens or credentials.
create function public.audit_vehicle_handover()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_paid numeric; v_held numeric;
begin
  select coalesce(sum(case when direction='refund' then -amount else amount end),0)
    into v_paid from public.payments where reservation_id=new.id and status='completed';
  select coalesce(sum(case when kind='collection' then amount else -amount end),0)
    into v_held from public.guarantee_entries where reservation_id=new.id and status='completed';
  insert into public.audit_logs(table_name,record_id,action,changed_by,old_data,new_data)
    values('reservations',new.id,'HANDOVER',auth.uid(),
      jsonb_build_object('status',old.status),
      jsonb_build_object('status',new.status,'totalDh',new.total_amount,'paidDh',v_paid,
        'franchiseAssuranceDh',new.franchise_assurance_amount,'heldDh',v_held));
  return new;
end; $$;
revoke all on function public.audit_vehicle_handover() from public,anon,authenticated;
create trigger reservations_handover_audit after update on public.reservations
  for each row when (old.status is distinct from new.status and new.status='in_progress')
  execute function public.audit_vehicle_handover();
