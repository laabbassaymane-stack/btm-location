import { login } from "./actions"

const errorMessages: Record<string, string> = {
  "invalid-input": "Veuillez renseigner votre email et votre mot de passe.",
  "invalid-credentials": "Email ou mot de passe incorrect.",
  unauthorized: "Votre compte ne possède pas les autorisations nécessaires.",
}

type LoginPageProps = {
  searchParams: Promise<{
    error?: string | string[]
  }>
}

export default async function AgencyLoginPage({
  searchParams,
}: LoginPageProps) {
  const params = await searchParams

  const errorCode = Array.isArray(params.error)
    ? params.error[0]
    : params.error

  const errorMessage = errorCode
    ? errorMessages[errorCode]
    : undefined

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f7f3] px-5">
      <section className="w-full max-w-md rounded-2xl border border-[#dfe3e5] bg-white p-8 shadow-lg">
        <div className="mb-8">
          <p className="text-sm font-semibold text-[#bd8a3b]">
            Espace agence
          </p>

          <h1 className="mt-2 text-3xl font-bold text-[#102b47]">
            Connexion
          </h1>

          <p className="mt-2 text-sm text-[#647384]">
            Accès réservé au propriétaire et au personnel autorisé.
          </p>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="mb-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        )}

        <form action={login} className="space-y-5">
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#10253c]">
              Email
            </span>

            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              className="h-11 w-full rounded-lg border border-[#dfe3e5] px-3 outline-none focus:border-[#bd8a3b]"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#10253c]">
              Mot de passe
            </span>

            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="h-11 w-full rounded-lg border border-[#dfe3e5] px-3 outline-none focus:border-[#bd8a3b]"
            />
          </label>

          <button
            type="submit"
            className="h-11 w-full rounded-lg bg-[#102b47] font-medium text-white hover:bg-[#173a5d]"
          >
            Se connecter
          </button>
        </form>

        <a
          href="/"
          className="mt-6 block text-center text-sm text-[#647384] hover:text-[#102b47]"
        >
          Retour au site
        </a>
      </section>
    </main>
  )
}