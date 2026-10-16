-- Harden staff lifecycle management without modifying already-applied migrations.

create table public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references public.profiles(id),
  email text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_invitations_email_present check (length(btrim(email)) > 3),
  constraint staff_invitations_expiry_valid check (expires_at > created_at),
  constraint staff_invitations_terminal_state check (
    accepted_at is null or revoked_at is null
  )
);

create unique index staff_invitations_pending_email_idx
  on public.staff_invitations (lower(email))
  where accepted_at is null and revoked_at is null;

create index staff_invitations_created_by_idx
  on public.staff_invitations(created_by);

alter table public.staff_invitations enable row level security;

create policy "owner can view staff invitations"
on public.staff_invitations
for select
to authenticated
using (public.is_owner());

grant select on public.staff_invitations to authenticated;

create trigger staff_invitations_set_updated_at
before update on public.staff_invitations
for each row execute function public.set_updated_at();

create trigger profiles_audit_log
after insert or update or delete on public.profiles
for each row execute function public.audit_record_change();

create trigger staff_invitations_audit_log
after insert or update or delete on public.staff_invitations
for each row execute function public.audit_record_change();

-- Staff writes must pass through the guarded RPCs below.
drop policy if exists "owner can create profiles" on public.profiles;
drop policy if exists "owner can update profiles" on public.profiles;
drop policy if exists "owner can delete profiles" on public.profiles;
revoke insert, update, delete on public.profiles from authenticated;

create or replace function public.register_staff_invitation(
  p_auth_user_id uuid,
  p_full_name text,
  p_email text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation_id uuid;
begin
  if not public.is_owner() then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;

  if p_auth_user_id is null
     or length(btrim(coalesce(p_full_name, ''))) < 2
     or p_email !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or p_expires_at <= now() then
    raise exception using errcode = '22023', message = 'invalid_staff_invitation';
  end if;

  insert into public.profiles (id, full_name, role, is_active)
  values (p_auth_user_id, btrim(p_full_name), 'receptionist', false);

  insert into public.staff_invitations (
    auth_user_id,
    email,
    expires_at,
    created_by
  ) values (
    p_auth_user_id,
    lower(btrim(p_email)),
    p_expires_at,
    auth.uid()
  )
  returning id into v_invitation_id;

  return v_invitation_id;
end;
$$;

create or replace function public.activate_staff_invitation()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_invitation public.staff_invitations%rowtype;
  v_profile public.profiles%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;

  select profile.* into v_profile
  from public.profiles profile
  where profile.id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'profile_not_found';
  end if;

  if v_profile.is_active then
    return v_user_id;
  end if;

  select invitation.* into v_invitation
  from public.staff_invitations invitation
  where invitation.auth_user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'invitation_not_found';
  end if;

  if v_invitation.accepted_at is not null then
    raise exception using errcode = 'P0001', message = 'invitation_already_accepted';
  end if;

  if v_invitation.revoked_at is not null then
    raise exception using errcode = 'P0001', message = 'invitation_revoked';
  end if;

  if v_invitation.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'invitation_expired';
  end if;

  update public.staff_invitations
  set accepted_at = now()
  where id = v_invitation.id;

  update public.profiles
  set is_active = true
  where id = v_user_id
    and role = 'receptionist';

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_not_activatable';
  end if;

  return v_user_id;
end;
$$;

create or replace function public.manage_staff_account(
  p_target_id uuid,
  p_action text,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_target public.profiles%rowtype;
begin
  if not public.is_owner() then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;

  select profile.* into v_target
  from public.profiles profile
  where profile.id = p_target_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'staff_not_found';
  end if;

  if p_action in ('suspend', 'revoke_invitation')
     and p_target_id = v_actor_id then
    raise exception using errcode = 'P0001', message = 'cannot_disable_self';
  end if;

  if p_action = 'suspend' then
    if not v_target.is_active then
      raise exception using errcode = 'P0001', message = 'staff_not_active';
    end if;

    if v_target.role = 'owner'
       and (select count(*) from public.profiles
            where role = 'owner' and is_active) <= 1 then
      raise exception using errcode = 'P0001', message = 'last_owner_required';
    end if;

    if length(btrim(coalesce(p_reason, ''))) < 3 then
      raise exception using errcode = '22023', message = 'reason_required';
    end if;

    update public.profiles set is_active = false where id = p_target_id;
  elsif p_action = 'reactivate' then
    if v_target.is_active then
      raise exception using errcode = 'P0001', message = 'staff_already_active';
    end if;

    if exists (
      select 1 from public.staff_invitations invitation
      where invitation.auth_user_id = p_target_id
        and invitation.accepted_at is null
    ) then
      raise exception using errcode = 'P0001', message = 'invitation_not_accepted';
    end if;

    update public.profiles set is_active = true where id = p_target_id;
  elsif p_action = 'revoke_invitation' then
    update public.staff_invitations
    set revoked_at = now()
    where auth_user_id = p_target_id
      and accepted_at is null
      and revoked_at is null;

    if not found then
      raise exception using errcode = 'P0001', message = 'no_pending_invitation';
    end if;
  else
    raise exception using errcode = '22023', message = 'invalid_staff_action';
  end if;

  insert into public.audit_logs (
    table_name,
    record_id,
    action,
    old_data,
    new_data,
    changed_by
  ) values (
    'profiles',
    p_target_id,
    upper(p_action),
    jsonb_build_object('is_active', v_target.is_active, 'role', v_target.role),
    jsonb_build_object('reason', nullif(btrim(coalesce(p_reason, '')), '')),
    v_actor_id
  );

  return true;
end;
$$;

create or replace function public.log_staff_access_reset(p_target_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;

  if not exists (select 1 from public.profiles where id = p_target_id) then
    raise exception using errcode = 'P0002', message = 'staff_not_found';
  end if;

  insert into public.audit_logs (
    table_name, record_id, action, changed_by
  ) values (
    'profiles', p_target_id, 'ACCESS_RESET_LINK_CREATED', auth.uid()
  );

  return true;
end;
$$;

revoke all on function public.register_staff_invitation(uuid, text, text, timestamptz) from public;
revoke all on function public.activate_staff_invitation() from public;
revoke all on function public.manage_staff_account(uuid, text, text) from public;
revoke all on function public.log_staff_access_reset(uuid) from public;

grant execute on function public.register_staff_invitation(uuid, text, text, timestamptz) to authenticated;
grant execute on function public.activate_staff_invitation() to authenticated;
grant execute on function public.manage_staff_account(uuid, text, text) to authenticated;
grant execute on function public.log_staff_access_reset(uuid) to authenticated;
