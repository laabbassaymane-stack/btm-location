import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { logout } from "./actions"

export default async function AgencyPage() {
  const supabase = await createClient()

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()

  const userId = claimsData?.claims?.sub

  if (claimsError || !userId) {
    redirect("/agency/login")
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .single()

  if (profileError || !profile?.is_active) {
    redirect("/agency/login?error=unauthorized")
  }

  return (
    <main className="min-h-screen bg-[#f8f7f3] p-6 md:p-10">
      <section className="mx-auto max-w-5xl rounded-2xl border border-[#dfe3e5] bg-white p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-[#bd8a3b]">
              Espace agence
            </p>

            <h1 className="mt-2 text-3xl font-bold text-[#102b47]">
              Bonjour, {profile.full_name}
            </h1>

            <p className="mt-2 text-[#647384]">
              Rôle : {profile.role}
            </p>
          </div>

          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg border border-[#dfe3e5] px-4 py-2 text-sm font-medium text-[#102b47]"
            >
              Se déconnecter
            </button>
          </form>
        </div>

        <div className="mt-10 rounded-xl bg-[#f8f7f3] p-6">
          <h2 className="font-semibold text-[#102b47]">
            Authentification réussie
          </h2>

          <p className="mt-2 text-sm text-[#647384]">
            Le véritable tableau de bord sera développé dans cette zone.
          </p>
        </div>
      </section>
    </main>
  )
}