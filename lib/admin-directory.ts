import type { StaffAccount, StaffClient } from "./admin-types"

type ClientDirectoryRow = {
  id: string
  full_name: string
  phone: string
  email: string | null
  reservations: Array<{ count: number }> | null
}

type StaffProfileRow = {
  id: string
  full_name: string
  role: StaffAccount["role"]
  is_active: boolean
}

type AuthDirectoryUser = {
  id: string
  email?: string | null
}

type StaffInvitationRow = {
  auth_user_id: string
  accepted_at: string | null
  expires_at: string
  revoked_at: string | null
}

export function toStaffClients(
  rows: readonly ClientDirectoryRow[]
): StaffClient[] {
  return rows.map((client) => ({
    id: client.id,
    name: client.full_name,
    phone: client.phone,
    email: client.email ?? undefined,
    reservationCount: client.reservations?.[0]?.count ?? 0,
  }))
}

export function toStaffAccounts(
  profiles: readonly StaffProfileRow[],
  users: readonly AuthDirectoryUser[],
  invitations: readonly StaffInvitationRow[] = [],
  now = new Date()
): StaffAccount[] {
  const emails = new Map(
    users.map((user) => [user.id, user.email ?? "—"])
  )

  const invitationByUser = new Map(
    invitations.map((invitation) => [invitation.auth_user_id, invitation])
  )

  return profiles.map((profile) => {
    const invitation = invitationByUser.get(profile.id)
    const unfinishedInvitation =
      invitation && !invitation.accepted_at ? invitation : undefined
    const status: StaffAccount["status"] = profile.is_active
      ? "active"
      : unfinishedInvitation
        ? unfinishedInvitation.revoked_at
          ? "revoked"
          : new Date(unfinishedInvitation.expires_at) > now
            ? "invited"
            : "expired"
        : "suspended"

    return {
      id: profile.id,
      name: profile.full_name,
      email: emails.get(profile.id) ?? "—",
      role: profile.role,
      active: profile.is_active,
      status,
      ...(unfinishedInvitation
        ? { invitationExpiresAt: unfinishedInvitation.expires_at }
        : {}),
    }
  })
}
