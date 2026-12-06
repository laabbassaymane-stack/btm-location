import 'server-only'
import { createHash } from 'node:crypto'
import { BackendError } from './admin-backend'
import { signatureDigest, validateSignature } from './agency-signature'
import { casablancaTimeToIso } from './casablanca-time'
import { contentRecord, query } from './cms-store'
import { clientContractDetails, contractFields, contractPaperFields, MIN_LICENSE_YEARS, validateContractDetails } from './contract-details'
import { issuedContractDocument, IssuedPdfInputError } from './issued-contract-pdf'
import type { Contract } from './contract-types'
import { signatureRecord } from './signature-store'

type Actor = { id: string; name: string }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const columns = 'id, reference, customer, issued_at, issued_by_name'
// Every contract issued before the numbered series used a BTM- prefix.
const numberedSeries = "reference NOT LIKE 'BTM-%'"
let initialized: Promise<unknown> | undefined

function schema() {
  initialized ??= (async () => {
    await query(`CREATE TABLE IF NOT EXISTS issued_rental_contracts (
      id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, customer TEXT NOT NULL,
      issued_at TEXT NOT NULL, issued_by TEXT NOT NULL, issued_by_name TEXT NOT NULL,
      request_hash TEXT NOT NULL, snapshot TEXT NOT NULL, pdf TEXT NOT NULL, pdf_hash TEXT NOT NULL
    )`)
    await query(`CREATE TABLE IF NOT EXISTS removed_rental_contracts (
      id TEXT PRIMARY KEY REFERENCES issued_rental_contracts(id),
      removed_by TEXT NOT NULL, removed_at TEXT NOT NULL
    )`)
    if (process.env.DATABASE_URL) {
      await query(`CREATE OR REPLACE FUNCTION prevent_issued_contract_change() RETURNS trigger
        LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Issued contracts are read-only'; END; $$`)
      await query(`CREATE OR REPLACE TRIGGER issued_contract_read_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON issued_rental_contracts
        FOR EACH STATEMENT EXECUTE FUNCTION prevent_issued_contract_change()`)
    } else {
      for (const event of ['UPDATE', 'DELETE']) {
        await query(`CREATE TRIGGER IF NOT EXISTS issued_contract_no_${event.toLowerCase()}
          BEFORE ${event} ON issued_rental_contracts
          BEGIN SELECT RAISE(ABORT, 'Issued contracts are read-only'); END`)
      }
    }
  })().catch(error => { initialized = undefined; throw error })
  return initialized
}

function metadata(row: Record<string, unknown>) {
  return {
    id: String(row.id), reference: String(row.reference), customer: String(row.customer),
    issuedAt: String(row.issued_at), issuedBy: String(row.issued_by_name),
  }
}

function digestPdf(pdf: Uint8Array) {
  return createHash('sha256').update(pdf).digest('hex')
}

async function parseContract(form: FormData) {
  function field(name: string, label: string, required = true) {
    const value = String(form.get(name) ?? '').trim()
    if ((required && !value) || value.length > 160 || /[\x00-\x1f]/.test(value)) {
      throw new BackendError(`${label} : renseignez une valeur valide.`, 400)
    }
    return value
  }
  function amount(name: string, label: string) {
    const value = field(name, label).replace(',', '.')
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) throw new BackendError(`${label} : montant invalide.`, 400)
    return value
  }
  const id = String(form.get('requestId') ?? '')
  if (!uuid.test(id)) throw new BackendError('Identifiant du contrat invalide.', 400)
  const customer = {
    name: field('customer', 'Nom du locataire'),
    phone: field('phone', 'Téléphone'),
    email: field('email', 'E-mail', false),
  }
  const pickupLocation = field('pickupLocation', 'Lieu de départ')
  const returnLocation = field('returnLocation', 'Lieu de retour')
  let pickupAt, returnAt, details
  try {
    pickupAt = casablancaTimeToIso(field('pickupAt', 'Départ'))
    returnAt = casablancaTimeToIso(field('returnAt', 'Retour'))
    if (returnAt <= pickupAt) throw new Error('Le retour doit être après le départ.')
    details = clientContractDetails(validateContractDetails({
      ...Object.fromEntries(Object.keys(contractFields).flatMap(key => {
        const value = form.get(key)
        return typeof value === 'string' && value.trim() ? [[key, value.trim()]] : []
      })),
      ...Object.fromEntries(Object.keys(contractPaperFields).filter(key => form.has(key)).map(key => [key, true])),
      insuranceExcess: amount('insuranceExcess', 'Franchise assurance'),
    }))
  } catch (error) {
    throw new BackendError(error instanceof Error ? error.message : 'Données du contrat invalides.', 400)
  }
  const displayAmounts = {
    dailyRate: amount('dailyRate', 'Tarif journalier'),
    total: amount('total', 'Total'),
    includedKm: form.get('includedKm') ? amount('includedKm', 'Kilométrage inclus') : undefined,
    extraKm: form.get('extraKm') ? amount('extraKm', 'Prix du kilomètre supplémentaire') : undefined,
  }
  const vehicle = {
    name: field('vehicleName', 'Véhicule'),
    registration: field('registration', 'Immatriculation'),
    deposit: Number(details.insuranceExcess),
    includedKm: displayAmounts.includedKm === undefined ? undefined : Number(displayAmounts.includedKm),
    extraKm: displayAmounts.extraKm === undefined ? undefined : Number(displayAmounts.extraKm),
  }
  const dailyRate = Number(displayAmounts.dailyRate)
  const total = Number(displayAmounts.total)
  const image = form.get('signature')
  let signature = ''
  if (image) {
    try {
      const validated = await validateSignature({
        name: customer.name, role: 'Locataire', reason: 'Signature du contrat', image,
        authorized: form.get('consent') === 'on', enabled: true, revision: 0,
        contractEnabled: false, contractTerms: '',
      })
      signature = validated.image
    } catch (error) {
      throw new BackendError(error instanceof Error ? error.message : 'Signature invalide.', 400)
    }
  }
  return { id, customer, vehicle, details, pickupAt, returnAt, pickupLocation, returnLocation, dailyRate, total, displayAmounts, signature }
}

export async function issueContract(actor: Actor, form: FormData) {
  const { id, signature, ...input } = await parseContract(form)
  const requestHash = signatureDigest(JSON.stringify([actor.id, input, signature]))
  await schema()
  const existing = async () => {
    const [row] = await query(`SELECT ${columns}, request_hash FROM issued_rental_contracts WHERE id = $1`, [id])
    if (!row) return null
    if (row.request_hash !== requestHash) throw new BackendError('Ce contrat est déjà enregistré. Ouvrez un nouveau contrat.', 409)
    return metadata(row)
  }
  const issued = await existing()
  if (issued) return issued

  const [{ content }, setting] = await Promise.all([contentRecord(), signatureRecord()])
  const { agency } = content
  const issuedAt = new Date().toISOString()
  for (let attempt = 0; attempt < 8; attempt++) {
    const [latest] = await query(`SELECT reference FROM issued_rental_contracts
      WHERE ${numberedSeries} ORDER BY CAST(reference AS BIGINT) DESC LIMIT 1`)
    const reference = String(BigInt(String(latest?.reference ?? '0')) + BigInt(1))
    const contract: Contract = {
      ...input, id, reservationId: '', reference,
      createdAt: issuedAt, expiresAt: '', bookingHash: '', templateVersion: 2,
      minimumLicenseYears: MIN_LICENSE_YEARS,
      agency: { name: agency.name, address: agency.address, phone: agency.phoneDisplay, email: agency.email },
      terms: setting?.contractEnabled ? setting.contractTerms.replace(/caution/gi, 'franchise assurance') : '',
      agencySignature: { name: '', role: '', image: '', revision: 0 },
      clientSignature: null,
    }
    if (signature) {
      contract.clientSignature = {
        name: input.customer.name, image: signature, signedAt: issuedAt,
        consent: 'J’accepte d’apposer ma signature sur ce contrat.', documentHash: signatureDigest(JSON.stringify(contract)),
      }
    }
    let pdf
    try {
      pdf = await issuedContractDocument(contract)
    } catch (error) {
      if (error instanceof IssuedPdfInputError) throw new BackendError(error.message, 400)
      if (error instanceof Error && error.message === 'Unsupported character in receipt text') {
        throw new BackendError('Un caractère saisi ne peut pas être imprimé dans le PDF.', 400)
      }
      throw error
    }
    // Only a committed PDF consumes a number. A competing save retries with the next reference.
    const [row] = await query(
      `INSERT INTO issued_rental_contracts
        (id, reference, customer, issued_at, issued_by, issued_by_name, request_hash, snapshot, pdf, pdf_hash)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT DO NOTHING RETURNING ${columns}`,
      [id, reference, input.customer.name, issuedAt, actor.id, actor.name, requestHash,
        JSON.stringify(contract), Buffer.from(pdf).toString('base64'), digestPdf(pdf)],
    )
    if (row) return metadata(row)
    const concurrent = await existing()
    if (concurrent) return concurrent
  }
  throw new BackendError('Enregistrement indisponible. Réessayez.', 503)
}

export async function issuedContractArchive(removed = false) {
  await schema()
  return (await query(`SELECT ${columns} FROM issued_rental_contracts
    WHERE ${numberedSeries} AND ${removed ? '' : 'NOT '}EXISTS (
      SELECT 1 FROM removed_rental_contracts WHERE removed_rental_contracts.id = issued_rental_contracts.id
    ) ORDER BY CAST(reference AS BIGINT) DESC`)).map(metadata)
}

export async function setIssuedContractRemoved(id: string, actor: Actor, removed: boolean) {
  if (!uuid.test(id)) throw new BackendError('Contrat introuvable.', 404)
  await schema()
  const [contract] = await query(`SELECT id FROM issued_rental_contracts WHERE id = $1 AND ${numberedSeries}`, [id])
  if (!contract) throw new BackendError('Contrat introuvable.', 404)
  if (removed) {
    await query(`INSERT INTO removed_rental_contracts (id, removed_by, removed_at) VALUES ($1, $2, $3)
      ON CONFLICT (id) DO NOTHING`, [id, actor.id, new Date().toISOString()])
  } else {
    await query('DELETE FROM removed_rental_contracts WHERE id = $1', [id])
  }
}

export async function issuedContractPdf(id: string, includeRemoved = false) {
  if (!uuid.test(id)) return null
  await schema()
  const [row] = await query(`SELECT reference, pdf, pdf_hash FROM issued_rental_contracts WHERE id = $1
    ${includeRemoved ? '' : 'AND id NOT IN (SELECT id FROM removed_rental_contracts)'}`, [id])
  if (!row) return null
  const bytes = Buffer.from(String(row.pdf), 'base64')
  if (digestPdf(bytes) !== row.pdf_hash) throw new BackendError('Intégrité du PDF non vérifiée.', 503)
  return { reference: String(row.reference), bytes: new Uint8Array(bytes) }
}
