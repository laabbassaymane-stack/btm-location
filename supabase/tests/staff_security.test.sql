begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

select has_table('public', 'staff_invitations', 'staff invitation registry exists');
select is(has_table_privilege('authenticated', 'public.profiles', 'INSERT'), false, 'staff cannot create profiles directly');
select is(has_table_privilege('authenticated', 'public.profiles', 'UPDATE'), false, 'staff cannot update profiles directly');
select is(has_table_privilege('authenticated', 'public.profiles', 'DELETE'), false, 'staff cannot delete profiles');

insert into auth.users (id, email) values
  ('51000000-0000-0000-0000-000000000001', 'staff-owner@example.invalid'),
  ('51000000-0000-0000-0000-000000000002', 'staff-invite@example.invalid');
insert into public.profiles (id, full_name, role, is_active) values
  ('51000000-0000-0000-0000-000000000001', 'Staff Owner', 'owner', true);

set local role authenticated;
set local request.jwt.claim.sub = '51000000-0000-0000-0000-000000000001';

select lives_ok(
  $$select public.register_staff_invitation(
    '51000000-0000-0000-0000-000000000002',
    'Invited Receptionist',
    'staff-invite@example.invalid',
    now() + interval '1 hour'
  )$$,
  'owner can register a receptionist invitation'
);
select is(
  (select is_active from public.profiles where id = '51000000-0000-0000-0000-000000000002'),
  false,
  'invited account starts inactive'
);
select is(
  (select role::text from public.profiles where id = '51000000-0000-0000-0000-000000000002'),
  'receptionist',
  'new staff role is restricted to receptionist'
);
select lives_ok(
  $$select public.renew_staff_invitation(
    '51000000-0000-0000-0000-000000000002', now() + interval '2 hours'
  )$$,
  'owner can replace an unaccepted invitation link'
);
select ok(
  (select expires_at > now() + interval '1 hour' from public.staff_invitations
   where auth_user_id = '51000000-0000-0000-0000-000000000002'),
  'replacement invitation receives a new expiry'
);
select throws_ok(
  $$update public.profiles set is_active = false where id = '51000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'direct profile mutation is rejected'
);

set local request.jwt.claim.sub = '51000000-0000-0000-0000-000000000002';
select throws_ok(
  $$select public.manage_staff_account('51000000-0000-0000-0000-000000000001', 'suspend', 'unauthorized')$$,
  '42501', 'owner_required', 'invited member cannot manage another account'
);
select throws_ok(
  $$select public.renew_staff_invitation('51000000-0000-0000-0000-000000000002', now() + interval '1 hour')$$,
  '42501', 'owner_required', 'invited member cannot renew their own invitation'
);
reset role;
update public.staff_invitations set revoked_at = now()
where auth_user_id = '51000000-0000-0000-0000-000000000002';
set local role authenticated;
select throws_ok(
  $$select public.activate_staff_invitation()$$,
  'P0001', 'invitation_revoked', 'revoked invitation cannot activate'
);
reset role;
update public.staff_invitations
set revoked_at = null, created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour'
where auth_user_id = '51000000-0000-0000-0000-000000000002';
set local role authenticated;
select throws_ok(
  $$select public.activate_staff_invitation()$$,
  'P0001', 'invitation_expired', 'expired invitation cannot activate'
);
reset role;
update public.staff_invitations set expires_at = now() + interval '1 hour'
where auth_user_id = '51000000-0000-0000-0000-000000000002';
set local role authenticated;
select lives_ok(
  $$select public.activate_staff_invitation()$$,
  'invited member can activate their own valid invitation'
);
select is(
  (select is_active from public.profiles where id = '51000000-0000-0000-0000-000000000002'),
  true,
  'activation enables the staff profile'
);
set local request.jwt.claim.sub = '51000000-0000-0000-0000-000000000001';
select ok(
  (select accepted_at is not null from public.staff_invitations
   where auth_user_id = '51000000-0000-0000-0000-000000000002'),
  'activation consumes the invitation'
);

select throws_ok(
  $$select public.manage_staff_account(
    '51000000-0000-0000-0000-000000000001', 'suspend', 'self test'
  )$$,
  'P0001', 'cannot_disable_self', 'owner cannot suspend their own account'
);
select throws_ok(
  $$select public.manage_staff_account(
    '51000000-0000-0000-0000-000000000002', 'suspend', null
  )$$,
  '22023', 'reason_required', 'suspension requires a reason'
);
select lives_ok(
  $$select public.manage_staff_account(
    '51000000-0000-0000-0000-000000000002', 'suspend', 'employment ended'
  )$$,
  'owner can suspend a staff account'
);
select is(
  (select is_active from public.profiles where id = '51000000-0000-0000-0000-000000000002'),
  false,
  'suspension immediately disables the profile'
);
set local request.jwt.claim.sub = '51000000-0000-0000-0000-000000000002';
select is(public.is_active_staff(), false, 'old suspended session loses staff permissions');
select throws_ok(
  $$select public.activate_staff_invitation()$$,
  'P0001', 'invitation_already_accepted', 'suspended staff cannot reactivate themselves using setup RPC'
);
set local request.jwt.claim.sub = '51000000-0000-0000-0000-000000000001';
select lives_ok(
  $$select public.manage_staff_account(
    '51000000-0000-0000-0000-000000000002', 'reactivate', null
  )$$,
  'owner can reactivate an accepted staff account'
);
select is(
  (select is_active from public.profiles where id = '51000000-0000-0000-0000-000000000002'),
  true,
  'reactivation restores the profile'
);
select ok(
  (select count(*) >= 4 from public.audit_logs
   where table_name in ('profiles', 'staff_invitations')),
  'staff lifecycle changes are audited'
);

select * from finish();
rollback;
