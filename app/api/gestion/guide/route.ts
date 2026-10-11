import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getAuthenticatedOwner } from '@/lib/team-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
}

export async function GET() {
  try {
    const owner = await getAuthenticatedOwner()
    if (owner.error) {
      for (const [name, value] of Object.entries(privateHeaders)) owner.error.headers.set(name, value)
      return owner.error
    }
    const pdf = await readFile(join(process.cwd(), 'private', 'owner-guide', 'guide-proprietaire.pdf'))
    return new Response(new Uint8Array(pdf), {
      headers: {
        ...privateHeaders,
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Guide-proprietaire-BTM-DRIVE.pdf"',
      },
    })
  } catch {
    return Response.json({ message: 'Guide indisponible. Réessayez plus tard.' }, { status: 503, headers: privateHeaders })
  }
}
