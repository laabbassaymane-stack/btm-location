import assert from "node:assert/strict"
import { test } from "node:test"
import {
  toStaffAccounts,
  toStaffClients,
} from "../lib/admin-directory"

test("client directory includes the reservation aggregate", () => {
  const [client] = toStaffClients([
    {
      id: "customer-1",
      full_name: "Amina El Mansouri",
      phone: "+212600000000",
      email: "amina@example.com",
      reservations: [{ count: 3 }],
    },
  ])

  assert.deepEqual(client, {
    id: "customer-1",
    name: "Amina El Mansouri",
    phone: "+212600000000",
    email: "amina@example.com",
    reservationCount: 3,
  })
})

test("staff directory joins private auth emails by profile id", () => {
  const accounts = toStaffAccounts(
    [
      {
        id: "owner-1",
        full_name: "Owner",
        role: "owner",
        is_active: true,
      },
      {
        id: "staff-1",
        full_name: "Reception",
        role: "receptionist",
        is_active: false,
      },
    ],
    [{ id: "owner-1", email: "owner@example.com" }]
  )

  assert.equal(accounts[0].email, "owner@example.com")
  assert.equal(accounts[0].active, true)
  assert.equal(accounts[0].status, "active")
  assert.equal(accounts[1].email, "—")
  assert.equal(accounts[1].active, false)
  assert.equal(accounts[1].status, "suspended")
})

test("pending staff invitations distinguish valid and expired setup links", () => {
  const profiles = [
    {
      id: "invited-1",
      full_name: "Invited",
      role: "receptionist" as const,
      is_active: false,
    },
    {
      id: "expired-1",
      full_name: "Expired",
      role: "receptionist" as const,
      is_active: false,
    },
    {
      id: "revoked-1",
      full_name: "Revoked",
      role: "receptionist" as const,
      is_active: false,
    },
  ]
  const accounts = toStaffAccounts(
    profiles,
    [],
    [
      {
        auth_user_id: "invited-1",
        accepted_at: null,
        revoked_at: null,
        expires_at: "2026-10-02T12:00:00.000Z",
      },
      {
        auth_user_id: "expired-1",
        accepted_at: null,
        revoked_at: null,
        expires_at: "2026-09-30T12:00:00.000Z",
      },
      {
        auth_user_id: "revoked-1",
        accepted_at: null,
        revoked_at: "2026-09-30T10:00:00.000Z",
        expires_at: "2026-10-02T12:00:00.000Z",
      },
    ],
    new Date("2026-10-01T12:00:00.000Z")
  )

  assert.equal(accounts[0].status, "invited")
  assert.equal(accounts[1].status, "expired")
  assert.equal(accounts[2].status, "revoked")
})
