import { readFile } from 'node:fs/promises'
import path from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, StandardFonts, popGraphicsState, pushGraphicsState, rgb, scale, translate, type PDFPage, type PDFFont } from 'pdf-lib'
import type { GlyphRun } from '@pdf-lib/fontkit'
import { casablancaLocalTime, casablancaTimeToIso } from './casablanca-time'
import { contractFields, contractPaperFields } from './contract-details'
import type { Contract } from './contract-types'
import { pdfFontBytes } from './pdf-font'
import { receiptTextRuns } from './receipt-text'

const width = 595.28
const height = 841.89
const sx = width / 1058
const sy = height / 1486
const vx = width / 1041
const vy = height / 1511
const black = rgb(0, 0, 0)
type Span = readonly [number, number]
type DateSpans = readonly [Span, Span, Span]
type PrintRun = { text: string; font: PDFFont } | { shaped: GlyphRun }
const arabicSpan = /([\p{Script=Arabic}](?:[\p{Script=Arabic}\p{Mark}]|\s+(?=[\p{Script=Arabic}]))*)/u

export class IssuedPdfInputError extends Error {}

function dateParts(value: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const printed = /^(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})$/.exec(value)
  const parts = iso ? [iso[3], iso[2], iso[1]] : printed?.slice(1)
  if (!parts) throw new IssuedPdfInputError('Date invalide. Utilisez le format jour/mois/année.')
  const normalized = `${parts[2]}-${parts[1]}-${parts[0]}`
  const date = new Date(`${normalized}T00:00:00Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== normalized) {
    throw new IssuedPdfInputError('Date invalide. Vérifiez le jour, le mois et l’année.')
  }
  return parts
}

function printedAmount(value: string | number | undefined) {
  if (value === undefined || value === '') return undefined
  const [whole, fraction] = String(value).split(/[.,]/)
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (fraction === undefined ? '' : `,${fraction}`)
}

export async function issuedContractDocument(c: Contract) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`Contrat BTM DRIVE ${c.reference}`)
  pdf.setAuthor(c.agency.name)
  const assets = path.join(process.cwd(), 'public', 'contracts')
  const fontPath = (file: string) => path.join(process.cwd(), 'node_modules', '@fontsource', file)
  const [serif, bold, extended, arabic, front, back, translation] = await Promise.all([
    pdf.embedFont(StandardFonts.TimesRoman),
    pdf.embedFont(StandardFonts.TimesRomanBold),
    readFile(fontPath('noto-sans/files/noto-sans-latin-ext-400-normal.woff')).then(bytes => pdf.embedFont(bytes, { subset: true })),
    readFile(fontPath('noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff')).then(bytes => fontkit.create(pdfFontBytes(bytes))),
    readFile(path.join(assets, 'issued-recto.png')).then(bytes => pdf.embedPng(bytes)),
    readFile(path.join(assets, 'issued-verso.png')).then(bytes => pdf.embedPng(bytes)),
    readFile(path.join(assets, 'issued-arabic.png')).then(bytes => pdf.embedPng(bytes)),
  ])
  const page = pdf.addPage([width, height])
  page.drawImage(front, { x: 0, y: 0, width, height })
  page.drawImage(translation, { x: 28 * sx, y: height - 1183 * sy, width: 707 * sx, height: 84 * sy })
  const details = c.details ?? {}
  const versoFields: [string, string][] = []

  function runs(value: string, font = serif): PrintRun[] {
    return value.normalize('NFC').replace(/\s+/g, ' ').trim().split(arabicSpan).flatMap((part, index): PrintRun[] => {
      if (!part) return []
      return index % 2 ? [{ shaped: arabic.layout(part) }] : receiptTextRuns(part, [font, extended])
    })
  }

  function runWidth(run: PrintRun, size: number): number {
    if ('font' in run) return run.font.widthOfTextAtSize(run.text, size)
    return run.shaped.advanceWidth * size / arabic.unitsPerEm
  }

  function drawRun(target: PDFPage, run: PrintRun, x: number, y: number, size: number) {
    if ('font' in run) {
      target.drawText(run.text, { x, y, size, font: run.font, color: black })
      return
    }
    const factor = size / arabic.unitsPerEm
    for (const [index, glyph] of run.shaped.glyphs.entries()) {
      const position = run.shaped.positions[index]
      const outline = glyph.path.toSVG()
      if (outline) {
        target.pushOperators(pushGraphicsState(), translate(x + position.xOffset * factor, y + position.yOffset * factor), scale(1, -1))
        target.drawSvgPath(outline, { x: 0, y: 0, scale: factor, color: black })
        target.pushOperators(popGraphicsState())
      }
      x += position.xAdvance * factor
    }
  }

  function text(value: string | number | undefined, start: number, end: number, guideY: number, options: {
    centered?: boolean; font?: PDFFont; size?: number; literal?: boolean; overflowLabel?: string
  } = {}) {
    if (value === undefined || value === '') return
    const original = String(value)
    const content = options.literal ? original : original.toLocaleUpperCase('fr')
    let textRuns = runs(content, options.font)
    const available = (end - start) * sx
    const nominal = (options.size ?? 16) * sx
    const widthAt = (size: number) => textRuns.reduce((sum, run) => sum + runWidth(run, size), 0)
    let fontSize = Math.min(nominal, available * nominal / Math.max(widthAt(nominal), 0.01))
    if (fontSize < 6.5 && options.overflowLabel) {
      versoFields.push([options.overflowLabel, original])
      const words = content.split(/\s+/)
      let shortened = ''
      for (const word of words) {
        const candidate = shortened ? `${shortened} ${word}` : word
        const candidateSize = runs(`${candidate}…`).reduce((sum, run) => sum + runWidth(run, 7), 0)
        if (candidateSize > available) break
        shortened = candidate
      }
      textRuns = runs(shortened ? `${shortened}…` : 'VOIR VERSO')
      fontSize = Math.min(nominal, available * nominal / widthAt(nominal))
    }
    let x = start * sx + (options.centered ? (available - widthAt(fontSize)) / 2 : 0)
    for (const run of textRuns) {
      drawRun(page, run, x, height - (guideY - 1) * sy, fontSize)
      x += runWidth(run, fontSize)
    }
  }

  function date(value: string | undefined, spans: DateSpans, guideY: number) {
    if (!value) return
    dateParts(value).forEach((part, index) => text(part, ...spans[index], guideY, { centered: true }))
  }

  function time(value: string, spans: readonly [Span, Span], guideY: number) {
    value.split(':').forEach((part, index) => text(part, ...spans[index], guideY, { centered: true }))
  }

  text(c.reference, 813, 943, 171, { size: 30, font: bold })
  text(c.vehicle.name, 320, 483, 195, { overflowLabel: 'Marque / modèle' })
  text(c.vehicle.registration, 640, 940, 195, { overflowLabel: 'Immatriculation' })

  const pickup = casablancaLocalTime(c.pickupAt)
  const returnTime = casablancaLocalTime(c.returnAt)
  text(c.pickupLocation, 101, 265, 259, { overflowLabel: 'Lieu de livraison' })
  date(pickup.slice(0, 10), [[101, 141], [156, 184], [199, 264]], 287)
  time(pickup.slice(11), [[101, 141], [167, 219]], 315)
  text(c.returnLocation, 347, 504, 259, { overflowLabel: 'Lieu de reprise' })
  date(returnTime.slice(0, 10), [[347, 382], [397, 428], [442, 504]], 287)
  time(returnTime.slice(11), [[347, 387], [412, 464]], 315)

  for (const [index, value] of [details.extension1, details.extension2].entries()) {
    if (!value) continue
    const match = /^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})(?:T|\s+(?:[àa]\s+)?)([01]\d|2[0-3])\s*[:hH]\s*([0-5]\d)$/.exec(value)
    if (!match) throw new IssuedPdfInputError(`Prolongation ${index + 1} : renseignez la date et l’heure.`)
    const [, day, hour, minute] = match
    const [d, m, y] = dateParts(day)
    try { casablancaTimeToIso(`${y}-${m}-${d}T${hour}:${minute}`) }
    catch (error) { throw new IssuedPdfInputError(`Prolongation ${index + 1} : ${(error as Error).message}`) }
    const guideY = index === 0 ? 273 : 311
    date(day, [[651, 700], [720, 753], [772, 807]], guideY)
    time(`${hour}:${minute}`, [[838, 874], [901, 958]], guideY)
  }

  for (const [index, prefix] of (['driver', 'second'] as const).entries()) {
    const [name, address, phone, birth, identity, passport, license] = index === 0
      ? [380, 400, 418, 438, 457, 479, 500] : [561, 581, 597, 619, 638, 661, 682]
    const label = (field: string) => `${index + 1}e conducteur – ${field}`
    text(index === 0 ? c.customer.name : details.secondName, 162, 1012, name, { overflowLabel: label('Nom et prénom') })
    text(details[`${prefix}Address`], 113, 1012, address, { overflowLabel: label('Adresse') })
    text(index === 0 ? c.customer.phone : details.secondPhone, 548, 1012, phone, { overflowLabel: label('Téléphone') })
    text(details[`${prefix}Nationality`], 136, 505, birth, { overflowLabel: label('Nationalité') })
    text(details[`${prefix}BirthPlace`], 557, 714, birth, { overflowLabel: label('Lieu de naissance') })
    date(details[`${prefix}BirthDate`], [[750, 808], [830, 870], [896, 972]], birth)
    text(details[`${prefix}Identity`], 136, 505, identity, { overflowLabel: label('CIN') })
    text(details[`${prefix}IdentityPlace`], 565, 713, identity, { overflowLabel: label('CIN délivrée à') })
    date(details[`${prefix}IdentityExpiry`], [[776, 809], [831, 872], [897, 973]], identity)
    for (const [field, guideY] of [['Passport', passport], ['License', license]] as const) {
      text(details[`${prefix}${field}`], 136, 505, guideY, { overflowLabel: contractFields[`${prefix}${field}`] })
      date(details[`${prefix}${field}Date`], [[575, 617], [639, 660], [680, 714]], guideY)
      date(details[`${prefix}${field}Expiry`], [[777, 809], [832, 871], [897, 973]], guideY)
    }
  }

  const boxes = [808, 846, 883, 921, 959, 996]
  for (const [index, key] of (Object.keys(contractPaperFields) as (keyof typeof contractPaperFields)[]).entries()) {
    if (!details[key]) continue
    const y = boxes[index]
    for (const direction of [-1, 1]) {
      page.drawLine({ start: { x: 194 * sx, y: height - (y - direction * 7) * sy },
        end: { x: 208 * sx, y: height - (y + direction * 7) * sy }, thickness: 1.05, color: black })
    }
  }
  const days = Math.max(1, Math.ceil((Date.parse(c.returnAt) - Date.parse(c.pickupAt)) / 86400000))
  text(days, 670, 716, 804, { centered: true })
  text(printedAmount(c.displayAmounts?.dailyRate ?? c.dailyRate), 779, 857, 804, { centered: true })
  text(printedAmount(c.displayAmounts?.total ?? c.total), 910, 978, 804, { centered: true })
  for (const [index, amountY, dateY] of [[1, 854, 880], [2, 910, 936], [3, 967, 992]] as const) {
    text(printedAmount(details[`advance${index}`]), 724, 807, amountY, { centered: true })
    text(printedAmount(details[`balance${index}`]), 900, 980, amountY, { centered: true })
    date(details[`paymentDate${index}`], [[704, 738], [755, 786], [804, 844]], dateY)
  }
  text('Franchise assurance :', 668, 846, 1019, { literal: true })
  text(details.insuranceExcess ? `${printedAmount(details.insuranceExcess)} DH` : undefined, 855, 1008, 1019)
  text(details.departureKm, 171, 516, 1050)
  text(details.returnKm, 670, 1009, 1050)
  text(details.fuel, 905, 967, 1188)

  for (const [index, signature] of [c.agencySignature, c.clientSignature].entries()) {
    if (!signature?.image) continue
    const image = await pdf.embedPng(Buffer.from(signature.image.split(',')[1], 'base64'))
    const fit = image.scaleToFit(235 * sx, 68 * sy)
    page.drawImage(image, { x: (index === 0 ? 48 : 550) * sx, y: height - 1308 * sy, ...fit })
  }

  const verso = pdf.addPage([width, height])
  verso.drawImage(back, { x: 0, y: 0, width, height })
  function condition(value: string, left: number, baseline: number, font = serif, size = 9.5) {
    verso.drawText(value, { x: left * vx, y: height - baseline * vy, size, font, color: black })
  }
  condition(`(permis délivré depuis au moins ${c.minimumLicenseYears} ans).`, 55, 244, serif, 9.1)
  const franchiseHeading = 'FRANCHISE ASSURANCE - PROLONGATION'
  condition(franchiseHeading, (540 + 1007 - bold.widthOfTextAtSize(franchiseHeading, 10.2) / vx) / 2, 618, bold, 10.2)
  const conditions = [
    'La franchise assurance applicable est indiquée au recto.',
    'Toute prolongation doit être autorisée par BTM DRIVE et',
    'accompagnée du règlement correspondant. Le loueur se',
    'réserve le droit de refuser une prolongation ; le locataire',
    'doit alors restituer immédiatement le véhicule.',
  ]
  conditions.forEach((line, index) => condition(line, 547, 641 + index * 20))

  const optional = [
    ['E-mail du locataire', c.customer.email],
    ['Kilométrage inclus', c.vehicle.includedKm === undefined ? '' : `${printedAmount(c.displayAmounts?.includedKm ?? c.vehicle.includedKm)} km/jour`],
    ['Kilomètre supplémentaire', c.vehicle.extraKm === undefined ? '' : `${printedAmount(c.displayAmounts?.extraKm ?? c.vehicle.extraKm)} DH`],
    ['État du véhicule', details.vehicleCondition], ['Accessoires remis', details.accessories],
  ] as const
  for (const [label, value] of optional) if (value) versoFields.push([label, value])
  for (const paragraph of c.terms.split('\n')) if (paragraph.trim()) versoFields.push(['Conditions complémentaires', paragraph.trim()])
  drawSupplement()

  pdf.getPages().forEach((printedPage, index) => printedPage.drawText(`${c.reference} · ${index + 1} / 2`, {
    x: width - 65, y: index === 1 && versoFields.length ? 7 : 14, size: 8, font: serif, color: black,
  }))
  return pdf.save()

  function drawSupplement() {
    if (!versoFields.length) return
    const x = 54 * vx
    const maxWidth = 938 * vx
    const size = 7.6
    const measured = (part: string) => runs(part).reduce((sum, run) => sum + runWidth(run, size), 0)
    const lines: string[] = []
    let line = ''
    for (const [label, value] of versoFields) {
      const field = `${label} : ${value.toLocaleUpperCase('fr')}`.normalize('NFC').replace(/\s+/g, ' ')
      const combined = line ? `${line}  |  ${field}` : field
      if (measured(combined) <= maxWidth) { line = combined; continue }
      if (line) lines.push(line)
      line = ''
      for (const word of field.split(' ')) {
        const next = line ? `${line} ${word}` : word
        if (line && measured(next) > maxWidth) { lines.push(line); line = word }
        else line = next
        if (measured(line) > maxWidth) throw new IssuedPdfInputError(`Texte trop long pour le contrat : ${label}.`)
      }
    }
    if (line) lines.push(line)
    if (lines.length > 7) throw new IssuedPdfInputError('Les informations complémentaires dépassent la place disponible sur le contrat. Raccourcissez-les.')
    verso.drawLine({ start: { x, y: height - 1404 * vy }, end: { x: x + maxWidth, y: height - 1404 * vy }, thickness: 0.3, color: black })
    for (const [index, line] of lines.entries()) {
      let left = x
      const y = height - (1418 + index * 12) * vy
      for (const run of runs(line)) {
        drawRun(verso, run, left, y, size)
        left += runWidth(run, size)
      }
    }
  }
}
