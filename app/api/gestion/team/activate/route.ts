import { validOrigin } from "@/lib/admin-backend"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { teamDatabaseError } from "@/lib/team-server"

export async function POST(request: Request) {
  if (!validOrigin(request)) {
    return Response.json(
      { message: "Origine non autorisée." },
      { status: 403 }
    )
  }

  const input = await request.json().catch(() => null)
  const password = typeof input?.password === "string" ? input.password : ""

  if (password.length < 12 || password.length > 128) {
    return Response.json(
      { message: "Le mot de passe doit contenir entre 12 et 128 caractères." },
      { status: 400 }
    )
  }

  const supabase = await createClient()
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()

  if (claimsError || !claimsData?.claims?.sub) {
    return Response.json(
      { message: "Lien invalide ou expiré." },
      { status: 401 }
    )
  }

  const admin = createAdminClient()
  const userId = claimsData.claims.sub
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("is_active")
    .eq("id", userId)
    .maybeSingle()
  if (profileError || !profile) {
    return Response.json({ message: "Compte introuvable." }, { status: 403 })
  }
  // Reject invalid setup attempts before changing the Auth password.
  if (!profile.is_active) {
    const { data: invitation, error: invitationError } = await admin
      .from("staff_invitations")
      .select("accepted_at, revoked_at, expires_at")
      .eq("auth_user_id", userId)
      .maybeSingle()
    if (invitationError || !invitation || invitation.accepted_at ||
        invitation.revoked_at || new Date(invitation.expires_at).getTime() <= Date.now()) {
      return Response.json(
        { message: "Ce lien est expiré, révoqué ou le compte est suspendu. Demandez un nouveau lien au propriétaire." },
        { status: 403 }
      )
    }
  }

  const { error: passwordError } = await supabase.auth.updateUser({ password })

  if (passwordError) {
    return Response.json(
      { message: "Le mot de passe n’a pas pu être enregistré." },
      { status: 400 }
    )
  }

  const { error: activationError } = await supabase.rpc(
    "activate_staff_invitation"
  )

  if (activationError) {
    return teamDatabaseError(
      activationError,
      "Impossible d’activer ce compte."
    )
  }

  return Response.json({ ok: true })
}
