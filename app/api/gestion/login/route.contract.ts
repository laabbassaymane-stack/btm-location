import { createClient } from "@/lib/supabase/server"
import { validOrigin } from "@/lib/admin-backend"

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message: "Origine non autorisée." }, { status: 403 })
  const body = await request.json().catch(() => null)

  const email =
    typeof body?.email === "string" ? body.email.trim() : ""

  const password =
    typeof body?.password === "string" ? body.password : ""

  if (!email || !password) {
    return Response.json(
      { message: "Renseignez votre adresse email et votre mot de passe." },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  const { data: authData, error: authError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    })

  if (authError || !authData.user) {
    return Response.json(
      { message: "Adresse email ou mot de passe incorrect." },
      { status: 401 }
    )
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", authData.user.id)
    .single()

  if (
    profileError ||
    !profile?.is_active ||
    !["owner", "receptionist"].includes(profile.role)
  ) {
    await supabase.auth.signOut()

    return Response.json(
      { message: "Ce compte ne peut pas accéder à l’espace de gestion." },
      { status: 403 }
    )
  }

  return Response.json({
    user: {
      id: authData.user.id,
      name: profile.full_name,
      email: authData.user.email ?? email,
      role: profile.role,
      source: "backend",
    },
  })
}
