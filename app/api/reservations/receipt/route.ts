import {isRealPayment} from '@/lib/real-payment'
import { PDFDocument, rgb } from 'pdf-lib'
import * as fontkit from '@pdf-lib/fontkit'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { agency } from '@/lib/site-data'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { receiptTextRuns } from '@/lib/receipt-text'
import { pdfFontBytes } from '@/lib/pdf-font'
import { receiptSignature } from '@/lib/signature-store'
import { signatureDigest } from '@/lib/agency-signature'

export const runtime = 'nodejs'

type ReceiptReservation = {
  id: string
  booking_reference: string
  pickup_at: string
  return_at: string
  total_amount: number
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

const hasArabic = (value:string) => /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(value)
const pdfFontkit = (fontkit as unknown as { default?: typeof fontkit }).default ?? fontkit

export async function GET(request: Request) {
  const url = new URL(request.url)
  const reservationId = url.searchParams.get('reservation') ?? ''
  const token = url.searchParams.get('token') ?? ''
  const paymentId = url.searchParams.get('payment') ?? ''
  const guaranteeId = url.searchParams.get('guarantee') ?? ''

  // Staff download a specific transaction, never a public-token URL exposed in the UI.
  if (paymentId || guaranteeId) {
    const staff = await createClient()
    const auth = await staff.auth.getUser()
    if (auth.error || !auth.data.user) return Response.json({ message:'Connexion requise.' }, { status:401 })
    const profile = await staff.from('profiles').select('role,is_active').eq('id',auth.data.user.id).single()
    if (profile.error || !profile.data?.is_active || !['owner','receptionist'].includes(profile.data.role)) return Response.json({ message:'Accès non autorisé.' }, { status:403 })
  }

  if (!reservationId || (!token && !paymentId && !guaranteeId)) {
    return Response.json({ message: 'Justificatif introuvable.' }, { status: 404 })
  }

  const supabase = createAdminClient()
  let bookingQuery = supabase
    .from('reservations')
    .select(
      'id, booking_reference, pickup_at, return_at, total_amount, customer:customers!reservations_customer_id_fkey(full_name), vehicle:vehicles!reservations_vehicle_id_fkey(brand, model)'
    )
    .eq('id', reservationId)
  if (!paymentId && !guaranteeId) bookingQuery = bookingQuery.eq('public_token', token)
  const { data, error } = await bookingQuery.maybeSingle()

  if (error || !data) {
    return Response.json({ message: 'Justificatif introuvable.' }, { status: 404 })
  }
  let booking = data as ReceiptReservation

  const { data: payments, error: paymentsError } = await supabase
    .from('payments')
    .select('id, amount, direction, status, external_reference, received_at, completed_at, receipt_snapshot, provider, metadata')
    .eq('reservation_id', booking.id)
    .eq('status', 'completed')
    .order('received_at', { ascending: false })

  if (paymentsError) {
    return Response.json({ message: 'Impossible de générer le justificatif.' }, { status: 500 })
  }

  const guarantee = guaranteeId ? await supabase.from('guarantee_entries').select('*').eq('id',guaranteeId).eq('reservation_id',booking.id).eq('status','completed').maybeSingle() : null
  if (guaranteeId && (!guarantee?.data || guarantee.error)) return Response.json({message:'Justificatif introuvable.'},{status:404})
  const entry = guarantee?.data
  const payment = entry ? {id:entry.id,amount:entry.amount,direction:'payment',status:entry.status,external_reference:entry.reference,received_at:entry.created_at,completed_at:entry.verified_at,receipt_snapshot:entry.receipt_snapshot} : payments?.find((item) => item.direction === 'payment' && (!paymentId || item.id === paymentId))
  if (!payment) {
    return Response.json({ message: 'Aucun paiement validé.' }, { status: 404 })
  }

  const snapshot = payment.receipt_snapshot as (Partial<ReceiptReservation> & {paidDh?:number;requiredDh?:number;heldDh?:number;realPaymentBalanceVersion?:number}) | null
  if (snapshot) booking = { ...booking, ...snapshot, id:booking.id }
  const netPaid = snapshot?.realPaymentBalanceVersion===1&&snapshot.paidDh!==undefined?snapshot.paidDh:(payments??[]).filter(isRealPayment).filter(item=>!snapshot||Date.parse(item.completed_at??item.received_at)<=Date.parse(payment.completed_at??payment.received_at)).reduce(
    (sum, item) => sum + (item.direction === 'refund' ? -item.amount : item.amount),
    0
  )
  const refunded = netPaid <= 0
  const demo = !entry&&!isRealPayment(payments!.find(item=>item.id===payment.id)!)

  const document = await PDFDocument.create()
  document.registerFontkit(pdfFontkit)
  document.setTitle(`Justificatif ${booking.booking_reference}`)
  document.setAuthor(agency.name)
  document.setSubject(entry?'Justificatif de franchise assurance':'Justificatif de paiement de réservation')
  const page = document.addPage([595.28, 841.89])
  const [regularBytes,boldBytes,arabicBytes,extendedBytes] = await Promise.all([
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff')),
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff')),
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff')),
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff')),
  ])
  // latin-ext excludes ordinary Latin letters. Subsetting also converts the
  // webfont container into an embeddable font program for PDF readers.
  const regular = await document.embedFont(regularBytes, { subset: true })
  const bold = await document.embedFont(boldBytes, { subset: true })
  const arabic = await document.embedFont(pdfFontBytes(arabicBytes))
  const extended = await document.embedFont(extendedBytes, { subset: true })
  const red = rgb(0.86, 0.15, 0.15)
  const green = rgb(0.09, 0.45, 0.2)
  const black = rgb(0.06, 0.06, 0.07)
  const muted = rgb(0.42, 0.42, 0.46)
  const line = rgb(0.88, 0.88, 0.9)
  const warning = rgb(1, 0.97, 0.88)
  const left = 50
  const right = 545

  page.drawText('BTM DRIVE', { x: left, y: 785, size: 10, font: bold, color: red })
  page.drawText(entry?'FRANCHISE ASSURANCE':'JUSTIFICATIF DE PAIEMENT', { x: left, y: 746, size: 23, font: bold, color: black })
  page.drawText(entry?(entry.kind==='collection'?'RECEPTION':entry.kind==='return'?'RESTITUTION':'RETENUE'):demo ? 'DEMONSTRATION' : refunded ? 'REMBOURSE' : 'PAIEMENT RECU', {
    x: 435,
    y: 785,
    size: 10,
    font: bold,
    color: refunded ? red : green,
  })
  page.drawLine({ start: { x: left, y: 728 }, end: { x: right, y: 728 }, thickness: 1.3, color: black })

  page.drawRectangle({ x: left, y: 665, width: 495, height: 42, color: warning })
  page.drawText(entry ? 'Mouvement de franchise assurance, distinct du règlement de location.' : demo ? 'Paiement simulé : aucune transaction réelle.' : "Ce document confirme le paiement. La réservation reste soumise à", {
    x: 63, y: 686, size: 10, font: regular, color: black,
  })
  page.drawText(entry ? 'Ce montant ne modifie pas le solde de la location.' : demo ? "La réservation reste soumise à la confirmation de l'agence." : "la confirmation de l'agence.", {
    x: 63, y: 672, size: 10, font: regular, color: black,
  })

  const fields = [
    ['Réservation', booking.booking_reference],
    ['Transaction', payment.external_reference ?? payment.id],
    [entry?'Date du mouvement':'Date du paiement', dateTime(payment.completed_at ?? payment.received_at)],
    ['Client', booking.customer?.full_name ?? '-'],
    ['Véhicule', booking.vehicle ? `${booking.vehicle.brand} ${booking.vehicle.model}` : '-'],
    ['Période', `${dateTime(booking.pickup_at)} - ${dateTime(booking.return_at)}`],
    [entry?(entry.kind==='collection'?'Montant reçu':entry.kind==='return'?'Montant restitué':'Montant retenu'):'Montant de ce paiement', money(payment.amount)],
    [entry?'Franchise assurance convenue':snapshot ? 'Montant net payé à cette date' : 'Montant net payé actuel', money(entry?(snapshot?.requiredDh??0):Math.max(0, netPaid))],
    [entry?'Montant détenu après ce mouvement':'Total de la location', money(entry?(snapshot?.heldDh??0):booking.total_amount)],
    [entry?'Type de mouvement':snapshot ? 'Solde à cette date' : 'Solde indicatif actuel', entry?(entry.kind==='collection'?'Réception vérifiée':entry.kind==='return'?'Restitution au client':'Retenue approuvée'):money(Math.max(0, booking.total_amount - netPaid))],
  ]

  fields.forEach(([label, rawValue], index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    const x = column === 0 ? left : 310
    const width = column === 0 ? 225 : 235
    const y = 625 - row * 70
    const value = rawValue
    page.drawText(label, { x, y, size: 8, font: regular, color: muted })
    const valueSize = value.length > 48 ? 8 : value.length > 34 ? 9 : 11
    const runs = receiptTextRuns(value, [bold, extended, arabic])
    const naturalWidth = runs.reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, valueSize), 0)
    const fittedSize = naturalWidth > width ? valueSize * width / naturalWidth : valueSize
    const fittedWidth = Math.min(naturalWidth, width)
    let cursor = hasArabic(value) ? x + width - fittedWidth : x
    for (const run of runs) {
      page.drawText(run.text, { x: cursor, y: y - 19, size: fittedSize, font: run.font, color: black })
      cursor += run.font.widthOfTextAtSize(run.text, fittedSize)
    }
    page.drawLine({ start: { x, y: y - 36 }, end: { x: x + width, y: y - 36 }, thickness: 0.7, color: line })
  })

  const signature = await receiptSignature(signatureDigest(JSON.stringify({booking,payments,entry})))
  if (signature) {
    const image = await document.embedPng(Buffer.from(signature.image.split(',')[1], 'base64'))
    const fit = image.scaleToFit(170, 55)
    page.drawText('Pour l’agence', { x:left, y:255, size:9, font:regular, color:muted })
    page.drawImage(image, { x:left, y:190, width:fit.width, height:fit.height })
    let cursor=left
    const runs=receiptTextRuns(`${signature.name} · ${signature.role}`, [bold,extended,arabic])
    const naturalWidth=runs.reduce((sum,run)=>sum+run.font.widthOfTextAtSize(run.text,8),0)
    const size=naturalWidth>495?8*495/naturalWidth:8
    for(const run of runs){page.drawText(run.text,{x:cursor,y:175,size,font:run.font,color:muted});cursor+=run.font.widthOfTextAtSize(run.text,size)}
    page.drawText(`Signature graphique · version ${signature.revision}`, { x:left, y:159, size:8, font:regular, color:muted })
  }
  page.drawLine({ start: { x: left, y: 145 }, end: { x: right, y: 145 }, thickness: 1, color: line })
  page.drawText(`${agency.name} - Casablanca - ${agency.phoneDisplay}`, {
    x: left, y: 124, size: 9, font: regular, color: muted,
  })
  page.drawText(`Généré le ${dateTime(new Date().toISOString())}`, {
    x: left, y: 107, size: 9, font: regular, color: muted,
  })
  page.drawText('Ce justificatif ne constitue pas un contrat de location.', {
    x: left, y: 83, size: 9, font: regular, color: muted,
  })

  const bytes = await document.save()
  const body = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer
  const filename = `BTM-${entry?'franchise-assurance':'justificatif'}-${booking.booking_reference}${(guaranteeId||paymentId)?`-${(guaranteeId||paymentId).slice(0,8)}`:''}.pdf`

  return new Response(body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
