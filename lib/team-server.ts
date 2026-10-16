import "server-only"

import { createClient } from "@/lib/supabase/server"

export async function getAuthenticatedOwner() {
  const supabase = await createClient()
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub

  if (claimsError || !userId) {
    return {
      error: Response.json(
        { message: "Session non authentifiée." },
        { status: 401 }
      ),
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .single()

  if (
    profileError ||
    !profile?.is_active ||
    profile.role !== "owner"
  ) {
    return {
      error: Response.json(
        { message: "Accès réservé au propriétaire." },
        { status: 403 }
      ),
    }
  }

  return { supabase, userId }
}

const databaseMessages: Record<string, string> = {
  cannot_disable_self: "Vous ne pouvez pas désactiver votre propre compte.",
  invitation_already_accepted: "Cette invitation a déjà été utilisée.",
  invitation_expired: "Cette invitation a expiré.",
  invitation_not_accepted: "L’invitation doit d’abord être acceptée.",
  invitation_not_found: "Invitation introuvable.",
  invitation_revoked: "Cette invitation a été révoquée.",
  last_owner_required: "Le dernier propriétaire actif doit être conservé.",
  no_pending_invitation: "Aucune invitation active à révoquer.",
  owner_required: "Accès réservé au propriétaire.",
  reason_required: "Un motif est obligatoire.",
  staff_already_active: "Ce compte est déjà actif.",
  staff_not_active: "Ce compte n’est pas actif.",
  staff_not_found: "Compte introuvable.",
}

export function teamDatabaseError(
  error: { message?: string; code?: string } | null,
  fallback: string
) {
  const message = error?.message
    ? databaseMessages[error.message] ?? fallback
    : fallback
  const status = error?.code === "42501" ? 403 : 400

  return Response.json({ message }, { status })
}
