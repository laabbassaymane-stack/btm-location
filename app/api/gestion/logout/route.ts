import { createClient } from "@/lib/supabase/server"

export async function POST() {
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