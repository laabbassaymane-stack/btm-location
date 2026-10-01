-- Allow an owner to replace an expired or revoked setup link safely.

create or replace function public.renew_staff_invitation(
  p_target_id uuid,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;

  if p_expires_at <= now() then
    raise exception using errcode = '22023', message = 'invalid_staff_invitation';
  end if;

  update public.staff_invitations
  set expires_at = p_expires_at,
      revoked_at = null
  where auth_user_id = p_target_id
    and accepted_at is null;

  if not found then
    raise exception using errcode = 'P0001', message = 'no_pending_invitation';
  end if;

  return true;
end;
$$;

revoke all on function public.renew_staff_invitation(uuid, timestamptz) from public;
grant execute on function public.renew_staff_invitation(uuid, timestamptz) to authenticated;
