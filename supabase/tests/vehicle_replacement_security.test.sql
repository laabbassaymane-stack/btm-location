begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
select has_trigger('public','reservations','reservations_require_vehicle_replacement_workflow','database protects reserved vehicle');
insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,status) values
('23000000-0000-4000-8000-000000000001','replacement-test-original','TEST','Original','REPLACEMENT-TEST-1','SUV','manual','diesel',5,100,'active'),
('23000000-0000-4000-8000-000000000002','replacement-test-other','TEST','Other','REPLACEMENT-TEST-2','SUV','manual','diesel',5,100,'active');
insert into public.customers(id,full_name,phone) values('33000000-0000-4000-8000-000000000001','TEST Replacement','0600000000');
insert into public.reservations(id,customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount) values
('43000000-0000-4000-8000-000000000001','33000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000001',now()+interval '10 days',now()+interval '13 days','agency','agency',100,300);
select throws_ok($$update public.reservations set vehicle_id='23000000-0000-4000-8000-000000000002' where id='43000000-0000-4000-8000-000000000001'$$,'P0001','vehicle_replacement_required','even privileged writes cannot silently replace the car');
select lives_ok($$update public.reservations set return_at=return_at+interval '1 day',vehicle_id=vehicle_id where id='43000000-0000-4000-8000-000000000001'$$,'date amendments retain the same car');
select * from finish();
rollback;
