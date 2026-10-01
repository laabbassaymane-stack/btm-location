import { createAdminClient } from "@/lib/supabase/admin"
import { validOrigin } from "@/lib/admin-backend"
import {
  getAuthenticatedOwner,
  teamDatabaseError,
} from "@/lib/team-server"

type RouteContext = { params: Promise<{ id: string }> }

export async function PATCH(request: Request, context: RouteContext) {
  if (!validOrigin(request)) {
    return Response.json(
      { message: "Origine non autorisée." },
      { status: 403 }
    )
  }

  const owner = await getAuthenticatedOwner()
  if (owner.error) return owner.error

  const { id } = await context.params
  const input = await request.json().catch(() => null)
  const action = typeof input?.action === "string" ? input.action : ""
  const reason = typeof input?.reason === "string" ? input.reason.trim() : ""

  if (
    !["suspend", "reactivate", "revoke_invitation", "renew_invitation", "reset_access"].includes(
      action
    )
  ) {
    return Response.json(
      { message: "Action d’équipe invalide." },
      { status: 400 }
    )
  }

  const admin = createAdminClient()

  if (action === "reset_access" || action === "renew_invitation") {
    const { data: targetProfile } = await owner.supabase
      .from("profiles")
      .select("is_active")
      .eq("id", id)
      .maybeSingle()
    if (!targetProfile) {
      return Response.json({ message: "Compte introuvable." }, { status: 404 })
    }
    if (action === "reset_access" && !targetProfile.is_active) {
      return Response.json(
        { message: "Réactivez le compte avant de réinitialiser son accès." },
        { status: 409 }
      )
    }
    if (action === "renew_invitation") {
      const { data: invitation } = await owner.supabase
        .from("staff_invitations")
        .select("accepted_at")
        .eq("auth_user_id", id)
        .maybeSingle()
      if (targetProfile.is_active || !invitation || invitation.accepted_at) {
        return Response.json(
          { message: "Ce compte n’a pas d’invitation à renouveler." },
          { status: 409 }
        )
      }
      // Revocation bans Auth as well as invalidating the database invitation.
      // Keep the profile inactive while allowing the replacement link to verify.
      const { error: unbanError } = await admin.auth.admin.updateUserById(id, {
        ban_duration: "none",
      })
      if (unbanError) {
        return Response.json(
          { message: "Impossible de renouveler l’accès au compte." },
          { status: 503 }
        )
      }
    }
    const { data: userData, error: userError } =
      await admin.auth.admin.getUserById(id)
    const email = userData.user?.email

    if (userError || !email) {
      return Response.json(
        { message: "Compte de connexion introuvable." },
        { status: 404 }
      )
    }

    const redirectOrigin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
      new URL(request.url).origin
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo: `${redirectOrigin}/gestion/activation` },
      })

    if (linkError || !linkData.properties.action_link) {
      console.error("Unable to create staff recovery link:", linkError)
      return Response.json(
        { message: "Impossible de créer le lien de réinitialisation." },
        { status: 500 }
      )
    }

    const { error: auditError } = action === "renew_invitation"
      ? await owner.supabase.rpc("renew_staff_invitation", {
          p_target_id: id,
          p_expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        })
      : await owner.supabase.rpc("log_staff_access_reset", {
          p_target_id: id,
        })

    if (auditError) {
      return teamDatabaseError(
        auditError,
        "Impossible d’enregistrer la réinitialisation."
      )
    }

    return Response.json(
      { setupUrl: linkData.properties.action_link },
      { headers: { "Cache-Control": "no-store" } }
    )
  }

  const { error } = await owner.supabase.rpc("manage_staff_account", {
    p_target_id: id,
    p_action: action,
    p_reason: reason || null,
  })

  if (error) {
    return teamDatabaseError(error, "Impossible de modifier ce compte.")
  }

  const banDuration = action === "reactivate" ? "none" : "876000h"
  const { error: authError } = await admin.auth.admin.updateUserById(id, {
    ban_duration: banDuration,
  })

  if (authError) {
    console.error("Unable to synchronize staff auth state:", authError)
    return Response.json(
      { message: "Le statut a été enregistré, mais la synchronisation de connexion a échoué. Contactez le propriétaire." },
      { status: 503 }
    )
  }

  return Response.json({ ok: true })
}
