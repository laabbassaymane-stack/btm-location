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
  assert.equal(accounts[1].email, "—")
  assert.equal(accounts[1].active, false)
})
