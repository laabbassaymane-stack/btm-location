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
  users: readonly AuthDirectoryUser[]
): StaffAccount[] {
  const emails = new Map(
    users.map((user) => [user.id, user.email ?? "—"])
  )

  return profiles.map((profile) => ({
    id: profile.id,
    name: profile.full_name,
    email: emails.get(profile.id) ?? "—",
    role: profile.role,
    active: profile.is_active,
  }))
}
