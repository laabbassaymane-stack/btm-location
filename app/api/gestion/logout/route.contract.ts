import { createClient } from "@/lib/supabase/server"
import { validOrigin } from "@/lib/admin-backend"

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message: "Origine non autorisée." }, { status: 403 })
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut()

  if (error) {
    return Response.json(
      { message: "La déconnexion a échoué." },
      { status: 500 }
    )
  }

  return Response.json({ ok: true })
}
