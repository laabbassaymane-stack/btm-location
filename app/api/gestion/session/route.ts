import { createClient } from "@/lib/supabase/server"

export async function GET() {
  const supabase = await createClient()

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()

  const userId = claimsData?.claims?.sub

  if (claimsError || !userId) {
    return Response.json(
      { message: "Session non authentifiée." },
      { status: 401 }
    )
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .single()

  if (
    profileError ||
    !profile?.is_active ||
    !["owner", "receptionist"].includes(profile.role)
  ) {
    await supabase.auth.signOut()

    return Response.json(
      { message: "Accès non autorisé." },
      { status: 403 }
    )
  }

  const { data: userData } = await supabase.auth.getUser()

  return Response.json(
    {
      user: {
        id: userId,
          name: profile.full_name,
          email: userData.user?.email ?? "",
          role: profile.role,
          source: "backend",
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  )
}
