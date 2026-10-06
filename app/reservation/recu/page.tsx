import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { agency } from '@/lib/site-data'
import { createAdminClient } from '@/lib/supabase/admin'
import {paymentReceiptNotice,receiptVehicleLabel} from '@/lib/receipt-document'

export const metadata: Metadata = {
  title: 'Justificatif de paiement',
  robots: { index: false, follow: false },
}

type ReceiptReservation = {
  id: string
  booking_reference: string
  pickup_at: string
  return_at: string
  total_amount: number
  status: string
  actual_vehicle?: unknown
  customer: { full_name: string } | null
  vehicle: { brand: string; model: string } | null
}

const money = (amount: number) =>
  `${new Intl.NumberFormat('fr-MA').format(amount)} DH`

const dateTime = (value: string) =>
  new Intl.DateTimeFormat('fr-MA', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Africa/Casablanca',
  }).format(new Date(value))

export default async function ReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ reservation?: string; token?: string }>
}) {
  const { reservation: reservationId, token } = await searchParams
  if (!reservationId || !token) notFound()

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('reservations')
    .select(
      'id, booking_reference, pickup_at, return_at, total_amount, status, actual_vehicle, customer:customers!reservations_customer_id_fkey(full_name), vehicle:vehicles!reservations_vehicle_id_fkey(brand, model)'
    )
    .eq('id', reservationId)
    .eq('public_token', token)
    .maybeSingle()

  if (error || !data) notFound()
  const booking = data as ReceiptReservation

  const { data: payments, error: paymentsError } = await supabase
    .from('payments')
    .select(
      'amount, direction, status, external_reference, received_at, provider'
    )
    .eq('reservation_id', booking.id)
    .eq('status', 'completed')
    .order('received_at', { ascending: false })

  if (paymentsError) notFound()
  const payment = payments?.find((item) => item.direction === 'payment')
  if (!payment) notFound()

  const netPaid = (payments ?? []).reduce(
    (sum, item) => sum + (item.direction === 'refund' ? -item.amount : item.amount),
    0
  )
  const refunded = netPaid <= 0
  const notice=paymentReceiptNotice(booking.status,payment.provider==='demo')

  return (
    <main className="receipt-page">
      <article className="receipt-document">
        <header>
          <div>
            <span className="eyebrow">BTM DRIVE</span>
            <h1>Justificatif de paiement</h1>
          </div>
          <strong>{refunded ? 'REMBOURSÉ' : 'PAIEMENT REÇU'}</strong>
        </header>

        <p className="receipt-warning">
          {notice[0]} {notice[1]}
        </p>

        <dl className="receipt-grid">
          <div><dt>Réservation</dt><dd>{booking.booking_reference}</dd></div>
          <div><dt>Transaction</dt><dd>{payment.external_reference ?? '—'}</dd></div>
          <div><dt>Date du paiement</dt><dd>{dateTime(payment.received_at)}</dd></div>
          <div><dt>Client</dt><dd>{booking.customer?.full_name ?? '—'}</dd></div>
          <div><dt>Véhicule</dt><dd>{receiptVehicleLabel(null,booking)}</dd></div>
          <div><dt>Période</dt><dd>{dateTime(booking.pickup_at)} → {dateTime(booking.return_at)}</dd></div>
          <div><dt>Montant initialement payé</dt><dd>{money(payment.amount)}</dd></div>
          <div><dt>Montant net payé</dt><dd>{money(Math.max(0, netPaid))}</dd></div>
          <div><dt>Total de la location</dt><dd>{money(booking.total_amount)}</dd></div>
          <div><dt>Solde indicatif</dt><dd>{money(Math.max(0, booking.total_amount - netPaid))}</dd></div>
        </dl>

        <footer>
          <p>{agency.name} · Casablanca · {agency.phoneDisplay}</p>
          <p>Document généré le {dateTime(new Date().toISOString())}</p>
        </footer>

        <a
          className="btn btn-red receipt-print"
          href={`/api/reservations/receipt?reservation=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(token)}`}
          download
        >
          Télécharger le PDF
        </a>
        <a className="btn btn-dark" href={`/reservation/contrat?reservation=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(token)}`}>Consulter et signer le contrat de location</a>
      </article>
    </main>
  )
}
