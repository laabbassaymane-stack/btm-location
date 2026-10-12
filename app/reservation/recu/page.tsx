import type { Metadata } from 'next'
import {ReceiptView} from '@/components/client/receipt-view'
import { notFound } from 'next/navigation'
import { agency } from '@/lib/site-data'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = {
  title: 'Justificatif de paiement',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
}

type ReceiptReservation = {
  id: string
  booking_reference: string
  pickup_at: string
  return_at: string
  total_amount: number
  status: string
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
      'id, booking_reference, pickup_at, return_at, total_amount, status, customer:customers!reservations_customer_id_fkey(full_name), vehicle:vehicles!reservations_vehicle_id_fkey(brand, model)'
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

  return <ReceiptView
    refunded={refunded}
    reference={booking.booking_reference}
    transaction={payment.external_reference ?? '—'}
    paymentDate={dateTime(payment.received_at)}
    client={booking.customer?.full_name ?? '—'}
    vehicle={booking.vehicle ? `${booking.vehicle.brand} ${booking.vehicle.model}` : '—'}
    pickupDate={dateTime(booking.pickup_at)}
    returnDate={dateTime(booking.return_at)}
    initialPaid={money(payment.amount)}
    netPaid={money(Math.max(0, netPaid))}
    rentalTotal={money(booking.total_amount)}
    balance={money(Math.max(0, booking.total_amount - netPaid))}
    agencyName={agency.name}
    agencyPhone={agency.phoneDisplay}
    generatedAt={dateTime(new Date().toISOString())}
    pdfHref={`/api/reservations/receipt?reservation=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(token)}`}
    contractHref={`/reservation/contrat?reservation=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(token)}`}
  />
}
