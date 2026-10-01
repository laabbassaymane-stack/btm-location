import { validOrigin } from "@/lib/admin-backend"
import { createClient } from "@/lib/supabase/server"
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
