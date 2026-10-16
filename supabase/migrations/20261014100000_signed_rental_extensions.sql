begin;
-- Extension documents and booking updates commit together. Originals remain
-- in their immutable archive; this table references rather than rewrites them.
create table public.signed_rental_extensions (
 id uuid primary key, reservation_id uuid not null references public.reservations(id),
 token uuid not null default gen_random_uuid() unique,
 status text not null check(status in ('awaiting_signature','signed','cancelled','expired')),
 approved_by uuid not null references public.profiles(id),
 request jsonb not null, baseline jsonb not null, document jsonb not null,
 hold_id uuid references public.reservation_holds(id),
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 signed_at timestamptz, signature jsonb, paper_content text
);
create unique index one_pending_rental_extension on public.signed_rental_extensions(reservation_id) where status='awaiting_signature';
alter table public.signed_rental_extensions enable row level security;
revoke all on public.signed_rental_extensions from public,anon,authenticated;
grant all on public.signed_rental_extensions to service_role;

create function public.signed_extension_baseline(b public.reservations)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('customer',b.customer_id,'vehicle',b.vehicle_id,'fleet',b.fleet_vehicle_id,
 'partner',b.partner_operation_id,'pickup',b.pickup_at,'return',b.return_at,
 'rate',b.daily_rate_locked,'total',b.total_amount,'options',b.selected_options);
$$;
revoke all on function public.signed_extension_baseline(public.reservations) from public,anon,authenticated;

create function public.manage_signed_extension(p_actor uuid,p_action text,p_request jsonb,p_document jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.signed_rental_extensions%rowtype; b public.reservations%rowtype;
 v_id uuid; v_role public.staff_role; v_days integer; v_end timestamptz; v_extra numeric; v_options numeric:=0;
 v_hold uuid; v_expiry timestamptz; v_option jsonb; v_signature jsonb; v_snapshot jsonb; v_new_options jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception using errcode='42501',message='server_required'; end if;
 if p_actor is not null then
  select role into v_role from public.profiles where id=p_actor and is_active and role in ('owner','receptionist') for share;
  if not found then raise exception using errcode='42501',message='staff_required'; end if;
 elsif p_action not in ('get','sign') then raise exception using errcode='42501',message='staff_required'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(to_jsonb(x)-'paper_content' order by x.created_at desc) from public.signed_rental_extensions x where x.reservation_id=(p_request->>'reservationId')::uuid),'[]');
 end if;
 v_id:=(p_request->>'id')::uuid;
 if p_action in ('create','preview') then
  if v_role is distinct from 'owner' then raise exception using errcode='42501',message='owner_required'; end if;
  if (p_action='create' and p_request->'reviewed' is distinct from 'true'::jsonb) or coalesce(p_request->>'days','') !~ '^[0-9]{1,2}$'
    or length(btrim(coalesce(p_request->>'reason',''))) not between 5 and 1000 then
   raise exception using errcode='22023',message='invalid_extension'; end if;
  v_days:=(p_request->>'days')::integer;
  if v_days not between 1 and 30 or v_id is null then raise exception using errcode='22023',message='invalid_extension'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('extension:'||v_id::text,0));
  select * into e from public.signed_rental_extensions where id=v_id;
  if found then
   if e.approved_by<>p_actor or e.request<>p_request then raise exception using errcode='P0001',message='request_key_reused'; end if;
   return to_jsonb(e)-'paper_content';
  end if;
  select * into b from public.reservations where id=(p_request->>'reservationId')::uuid for update;
  if not found then raise exception using errcode='P0002',message='reservation_not_found'; end if;
  if b.status not in ('confirmed','in_progress') or b.return_at<=now() or b.contract_prepared_at is null or b.partner_operation_id is not null then
   raise exception using errcode='P0001',message='extension_blocked'; end if;
  if public.signed_extension_baseline(b) is distinct from p_document->'baseline' then raise exception using errcode='P0001',message='reservation_changed'; end if;
  if coalesce(p_document->>'originalContractId','')='' or coalesce(p_document->>'originalContractHash','')='' then
   raise exception using errcode='22023',message='signed_original_required'; end if;
  -- Expired offers release only their own temporary hold; no active rental changes.
  update public.reservation_holds set released_at=now(),release_reason='extension_expired' where id in
   (select hold_id from public.signed_rental_extensions where reservation_id=b.id and status='awaiting_signature' and expires_at<=now());
  update public.signed_rental_extensions set status='expired' where reservation_id=b.id and status='awaiting_signature' and expires_at<=now();
  if exists(select 1 from public.signed_rental_extensions where reservation_id=b.id and status='awaiting_signature') then
   raise exception using errcode='P0001',message='extension_pending'; end if;
  v_end:=b.return_at+v_days*interval '24 hours';
  if v_end-b.pickup_at>interval '90 days' then raise exception using errcode='22023',message='invalid_extension'; end if;
  -- Keep frozen daily-option prices; once-per-rental options are not charged twice.
  for v_option in select value from jsonb_array_elements(b.selected_options) loop
   if v_option->>'unit'='day' then
    if jsonb_typeof(coalesce(v_option->'unitPriceDh',v_option->'price')) is distinct from 'number' then
     raise exception using errcode='22023',message='invalid_option_price'; end if;
    v_options:=v_options+coalesce((v_option->>'unitPriceDh')::numeric,(v_option->>'price')::numeric);
   end if;
  end loop;
  if v_options<0 then raise exception using errcode='22023',message='invalid_option_price'; end if;
  v_extra:=round((b.daily_rate_locked+v_options)*v_days,2);
  if v_extra<=0 then raise exception using errcode='22023',message='invalid_extension'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(b.fleet_vehicle_id::text,0));
  if not exists(select 1 from public.vehicles where id=b.fleet_vehicle_id and status='active') or
    exists(select 1 from public.reservations r where r.id<>b.id and r.fleet_vehicle_id=b.fleet_vehicle_id and r.status in ('confirmed','in_progress') and r.pickup_at<v_end and r.return_at>b.return_at) or
    exists(select 1 from public.vehicle_blocks x where x.vehicle_id=b.fleet_vehicle_id and x.starts_at<v_end and x.ends_at>b.return_at) or
    exists(select 1 from public.reservation_holds h where h.reservation_id<>b.id and h.vehicle_id=b.fleet_vehicle_id and h.released_at is null and h.expires_at>now() and h.starts_at<v_end and h.ends_at>b.return_at) then
   raise exception using errcode='P0001',message='vehicle_unavailable'; end if;
  v_expiry:=least(now()+interval '24 hours',b.return_at);
  if p_action='preview' then return jsonb_build_object('document',(p_document-'baseline')||jsonb_build_object(
   'oldReturnAt',b.return_at,'returnAt',v_end,'days',v_days,'dailyRate',b.daily_rate_locked,'dailyOptions',v_options,
   'extraAmount',v_extra,'oldTotal',b.total_amount,'total',b.total_amount+v_extra)); end if;
  insert into public.reservation_holds(reservation_id,vehicle_id,starts_at,ends_at,expires_at)
   values(b.id,b.fleet_vehicle_id,b.return_at,v_end,v_expiry)
   on conflict(reservation_id) do update set vehicle_id=excluded.vehicle_id,starts_at=excluded.starts_at,
    ends_at=excluded.ends_at,expires_at=excluded.expires_at,released_at=null,release_reason=null
   where public.reservation_holds.released_at is not null or public.reservation_holds.expires_at<=now()
   returning id into v_hold;
  if not found then raise exception using errcode='P0001',message='checkout_in_progress'; end if;
  insert into public.signed_rental_extensions(id,reservation_id,status,approved_by,request,baseline,document,hold_id,expires_at)
   values(v_id,b.id,'awaiting_signature',p_actor,p_request,public.signed_extension_baseline(b),
    (p_document-'baseline')||jsonb_build_object('oldReturnAt',b.return_at,'returnAt',v_end,'days',v_days,'dailyRate',b.daily_rate_locked,
     'dailyOptions',v_options,'extraAmount',v_extra,'oldTotal',b.total_amount,'total',b.total_amount+v_extra),v_hold,v_expiry) returning * into e;
  update public.signed_rental_extensions set document=document||jsonb_build_object('documentHash',
   encode(sha256(convert_to(document::text,'UTF8')),'hex')) where id=e.id returning * into e;
  insert into public.audit_logs(table_name,record_id,action,new_data,changed_by)
   values('reservations',b.id,'EXTENSION_APPROVED',jsonb_build_object('extensionId',e.id,'days',v_days,'extraAmount',v_extra),p_actor);
  return to_jsonb(e)-'paper_content';
 end if;
 -- Consistent lock order: booking before extension, as for create/payment/status.
 select * into e from public.signed_rental_extensions where id=v_id;
 if not found or (p_actor is null and e.token is distinct from (p_request->>'token')::uuid) then
  raise exception using errcode='P0002',message='extension_not_found'; end if;
 if p_action='get' then return to_jsonb(e); end if;
 select * into b from public.reservations where id=e.reservation_id for update;
 select * into e from public.signed_rental_extensions where id=v_id for update;
 if p_action='cancel' then
  if v_role is distinct from 'owner' then raise exception using errcode='42501',message='owner_required'; end if;
  if e.status='signed' then raise exception using errcode='P0001',message='extension_immutable'; end if;
  if e.status in ('cancelled','expired') then return jsonb_build_object('cancelled',true); end if;
  update public.signed_rental_extensions set status='cancelled' where id=e.id;
  update public.reservation_holds set released_at=now(),release_reason='extension_cancelled' where id=e.hold_id and released_at is null;
  insert into public.audit_logs(table_name,record_id,action,new_data,changed_by) values('reservations',b.id,'EXTENSION_CANCELLED',jsonb_build_object('extensionId',e.id),p_actor);
  return jsonb_build_object('cancelled',true);
 end if;
 if p_action<>'sign' then raise exception using errcode='22023',message='invalid_extension'; end if;
 -- Lost-response retries return the archived result without applying it twice.
 if e.status='signed' then return to_jsonb(e)-'paper_content'; end if;
 if e.status<>'awaiting_signature' or e.expires_at<=now() then raise exception using errcode='P0001',message='extension_expired'; end if;
 if b.status not in ('confirmed','in_progress') or b.partner_operation_id is not null or
    public.signed_extension_baseline(b)<>e.baseline then raise exception using errcode='P0001',message='reservation_changed'; end if;
 perform 1 from public.profiles where id=e.approved_by and is_active and role='owner' for share;
 if not found then raise exception using errcode='42501',message='owner_required'; end if;
 if p_request->>'documentHash' is distinct from e.document->>'documentHash' then
  raise exception using errcode='P0001',message='extension_changed'; end if;
 v_signature:=p_document->'signature';
 if v_signature->>'method'='paper' then
  if p_actor is null or p_request->'confirmed' is distinct from 'true'::jsonb or coalesce(p_document->>'paperContent','')='' then
   raise exception using errcode='22023',message='signature_required'; end if;
 elsif v_signature->>'method'='digital' then
  if p_actor is not null or v_signature->'consent' is distinct from 'true'::jsonb or coalesce(v_signature->>'image','')='' then
   raise exception using errcode='22023',message='signature_required'; end if;
 else raise exception using errcode='22023',message='signature_required'; end if;
 v_end:=(e.document->>'returnAt')::timestamptz;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(b.fleet_vehicle_id::text,0));
 if not exists(select 1 from public.vehicles where id=b.fleet_vehicle_id and status='active') or
    exists(select 1 from public.reservations r where r.id<>b.id and r.fleet_vehicle_id=b.fleet_vehicle_id and r.status in ('confirmed','in_progress') and r.pickup_at<v_end and r.return_at>b.return_at) or
    exists(select 1 from public.vehicle_blocks x where x.vehicle_id=b.fleet_vehicle_id and x.starts_at<v_end and x.ends_at>b.return_at) or
    exists(select 1 from public.reservation_holds h where h.reservation_id<>b.id and h.vehicle_id=b.fleet_vehicle_id and h.released_at is null and h.expires_at>now() and h.starts_at<v_end and h.ends_at>b.return_at) then
  raise exception using errcode='P0001',message='vehicle_unavailable'; end if;
 select coalesce(jsonb_agg(value||case when value->>'unit'='day' then
   (case when value ? 'quantity' then jsonb_build_object('quantity',(value->>'quantity')::numeric+(e.document->>'days')::integer) else '{}'::jsonb end)||
   (case when value ? 'totalDh' then jsonb_build_object('totalDh',(value->>'totalDh')::numeric+coalesce((value->>'unitPriceDh')::numeric,(value->>'price')::numeric)*(e.document->>'days')::integer) else '{}'::jsonb end)||
   (case when value ? 'total' then jsonb_build_object('total',(value->>'total')::numeric+coalesce((value->>'unitPriceDh')::numeric,(value->>'price')::numeric)*(e.document->>'days')::integer) else '{}'::jsonb end)
   else '{}'::jsonb end),'[]') into v_new_options from jsonb_array_elements(b.selected_options);
 v_snapshot:=b.pricing_snapshot||jsonb_build_object('lastSignedExtensionId',e.id,'days',ceil(extract(epoch from(v_end-b.pickup_at))/86400),
  'totalAmountDh',(e.document->>'total')::numeric,'options',v_new_options);
 if jsonb_typeof(b.pricing_snapshot->'baseAmountDh')='number' then v_snapshot:=v_snapshot||jsonb_build_object('baseAmountDh',(b.pricing_snapshot->>'baseAmountDh')::numeric+(e.document->>'dailyRate')::numeric*(e.document->>'days')::integer); end if;
 if jsonb_typeof(b.pricing_snapshot->'rentalAmountDh')='number' then v_snapshot:=v_snapshot||jsonb_build_object('rentalAmountDh',(b.pricing_snapshot->>'rentalAmountDh')::numeric+(e.document->>'dailyRate')::numeric*(e.document->>'days')::integer); end if;
 if jsonb_typeof(b.pricing_snapshot->'optionsTotalDh')='number' then v_snapshot:=v_snapshot||jsonb_build_object('optionsTotalDh',(b.pricing_snapshot->>'optionsTotalDh')::numeric+(e.document->>'dailyOptions')::numeric*(e.document->>'days')::integer); end if;
 update public.reservations set return_at=v_end,total_amount=(e.document->>'total')::numeric,
  pricing_snapshot=v_snapshot,selected_options=v_new_options,
  updated_by=coalesce(p_actor,e.approved_by) where id=b.id;
 update public.signed_rental_extensions set status='signed',signed_at=now(),
  signature=v_signature||jsonb_build_object('signedAt',now(),'recordedBy',p_actor),paper_content=p_document->>'paperContent' where id=e.id returning * into e;
 update public.reservation_holds set released_at=now(),release_reason='extension_signed' where id=e.hold_id;
 insert into public.audit_logs(table_name,record_id,action,old_data,new_data,changed_by)
  values('reservations',b.id,'EXTENSION_SIGNED',jsonb_build_object('return_at',b.return_at,'total_amount',b.total_amount),
    jsonb_build_object('extensionId',e.id,'return_at',v_end,'total_amount',e.document->'total','method',v_signature->>'method'),coalesce(p_actor,e.approved_by));
 return to_jsonb(e)-'paper_content';
end; $$;
revoke all on function public.manage_signed_extension(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.manage_signed_extension(uuid,text,jsonb,jsonb) to service_role;
commit;
