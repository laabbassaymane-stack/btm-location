begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
select has_column('public','reservations','staff_creation_key','staff retry key exists');
select is(has_function_privilege('anon','public.create_staff_reservation(uuid,jsonb,jsonb)','EXECUTE'),false,'anonymous cannot invoke staff booking RPC');
select is(has_function_privilege('authenticated','public.create_staff_reservation(uuid,jsonb,jsonb)','EXECUTE'),false,'staff cannot submit their own prices directly to the RPC');
select is(has_function_privilege('service_role','public.create_staff_reservation(uuid,jsonb,jsonb)','EXECUTE'),true,'secured server may invoke staff booking RPC');
select * from finish();
rollback;
