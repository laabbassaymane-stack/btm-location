import { createAdminClient } from "@/lib/supabase/admin"
import { validOrigin } from "@/lib/admin-backend"
import {
  getAuthenticatedOwner,
  teamDatabaseError,
} from "@/lib/team-server"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const INVITATION_LIFETIME_MS = 60 * 60 * 1000

export async function POST(request: Request) {
  if (!validOrigin(request)) {
    return Response.json(
      { message: "Origine non autorisée." },
      { status: 403 }
    )
  }

  const owner = await getAuthenticatedOwner()
  if (owner.error) return owner.error

  const input = await request.json().catch(() => null)
  const name = typeof input?.name === "string" ? input.name.trim() : ""
  const email =
    typeof input?.email === "string" ? input.email.trim().toLowerCase() : ""

  if (name.length < 2 || name.length > 120 || !EMAIL_PATTERN.test(email)) {
    return Response.json(
      { message: "Le nom ou l’adresse email est invalide." },
      { status: 400 }
    )
  }

  const admin = createAdminClient()
  const { data: usersPage, error: listError } =
    await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })

  if (listError) {
    console.error("Unable to verify staff email:", listError)
    return Response.json(
      { message: "Impossible de vérifier l’adresse de connexion." },
      { status: 500 }
    )
  }

  if (
    usersPage.users.some(
      (user) => user.email?.toLowerCase() === email
    )
  ) {
    return Response.json(
      { message: "Un compte utilise déjà cette adresse email." },
      { status: 409 }
    )
  }

  const redirectOrigin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
    new URL(request.url).origin
  const expiresAt = new Date(
    Date.now() + INVITATION_LIFETIME_MS
  ).toISOString()
  const { data: linkData, error: linkError } =
    await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: {
        data: { full_name: name, role: "receptionist" },
        redirectTo: `${redirectOrigin}/gestion/activation`,
      },
    })

  if (linkError || !linkData.user || !linkData.properties.action_link) {
    console.error("Unable to create staff invitation:", linkError)
    return Response.json(
      { message: "Impossible de créer l’invitation." },
      { status: 500 }
    )
  }

  const { error: registrationError } = await owner.supabase.rpc(
    "register_staff_invitation",
    {
      p_auth_user_id: linkData.user.id,
      p_full_name: name,
      p_email: email,
      p_expires_at: expiresAt,
    }
  )

  if (registrationError) {
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("id", linkData.user.id)
      .maybeSingle()

    if (!existingProfile) {
      await admin.auth.admin.deleteUser(linkData.user.id)
    }

    return teamDatabaseError(
      registrationError,
      "Impossible d’enregistrer l’invitation."
    )
  }

  return Response.json(
    {
      accountId: linkData.user.id,
      setupUrl: linkData.properties.action_link,
      expiresAt,
    },
    {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
