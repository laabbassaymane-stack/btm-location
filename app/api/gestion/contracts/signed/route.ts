import { createClient } from '@/lib/supabase/server'
import { query } from '@/lib/cms-store'
import { contractPdf } from '@/lib/contract-pdf'
import type { Contract } from '@/lib/contract-types'
import {contractSigned,contractSignedAt} from '@/lib/contract-types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
}

function message(text: string, status: number) {
  return Response.json({ message: text }, { status, headers: privateHeaders })
}

// This endpoint never creates a draft, exposes a signing token or changes a contract.
export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { data: claims, error: claimsError } = await supabase.auth.getClaims()
    const userId = claims?.claims?.sub
    if (claimsError || !userId) return message('Connexion requise.', 401)

    const { data: profile, error: profileError } = await supabase
      .from('profiles').select('role, is_active').eq('id', userId).single()
    if (profileError || !profile?.is_active || !['owner', 'receptionist'].includes(profile.role)) {
      return message('Accès réservé au personnel actif.', 403)
    }

    const url = new URL(request.url)
    const reservation = url.searchParams.get('reservation') ?? ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reservation)) {
      return message('Référence de réservation invalide.', 400)
    }

    // Read with the staff session, not the service key, to respect reservation RLS.
    const { data: booking, error: bookingError } = await supabase
      .from('reservations').select('id').eq('id', reservation).maybeSingle()
    if (bookingError) return message('Impossible de vérifier l’accès au dossier.', 503)
    if (!booking) return message('Réservation introuvable.', 404)

    const rows = await query(
      'SELECT data FROM rental_contracts WHERE reservation_id=$1 AND signed_at IS NOT NULL LIMIT 1',
      [reservation],
    )
    if (!rows.length) {
      return url.searchParams.get('pdf') === '1'
        ? message('Aucun contrat signé disponible.', 404)
        : Response.json({ signedContract: null }, { headers: privateHeaders })
    }
    const contract = JSON.parse(String(rows[0].data)) as Contract
    if (contract.reservationId !== reservation || !contractSigned(contract)) {
      return message('Contrat signé indisponible.', 503)
    }

    if (url.searchParams.get('pdf') === '1') {
      const filename = `BTM-contrat-${contract.reference.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 80)}.pdf`
      const disposition = url.searchParams.get('preview') === '1' ? 'inline' : 'attachment'
      return new Response(new Uint8Array(await contractPdf(contract)), {
        headers: {
          ...privateHeaders,
          'Content-Type': 'application/pdf',
          'Content-Disposition': `${disposition}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        },
      })
    }
    return Response.json({ signedContract: { signedAt: contractSignedAt(contract), ...(contract.paperSignature?{method:'paper'}:{}) } }, { headers: privateHeaders })
  } catch {
    return message('Contrat signé indisponible. Réessayez plus tard.', 503)
  }
}
