import { editableCopyKeys, type SiteContent } from './site-content'
import type { Locale } from './site-data'

const locales: Locale[] = ['fr', 'en', 'ar']
const text = (value: unknown, max = 1000) => {
  if (typeof value !== 'string' || value.length > max) throw new Error('Un texte est manquant ou trop long.')
  return value.trim()
}
const positive = (value: unknown, allowZero = false) => {
  const number = Number(value)
  if (!Number.isFinite(number) || number < (allowZero ? 0 : 0.01) || number > 10_000_000) throw new Error('Un tarif ou un montant est invalide.')
  return number
}
const localized = (value: unknown, max = 1000) => {
  const object = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return { fr: text(object.fr, max), en: text(object.en, max), ar: text(object.ar, max) }
}
const safeUrl = (value: unknown, image = false) => {
  const url = text(value, 2000)
  if (image && /^\/[a-zA-Z0-9/_-]+\.(jpe?g|png|webp|svg)$/.test(url)) return url
  if (image && /^\/api\/gestion\/media\/[a-f0-9]{32}\.(jpe?g|png|webp)$/.test(url)) return url
  if (!url.startsWith('https://')) throw new Error('Utilisez une URL HTTPS valide.')
  try { new URL(url) } catch { throw new Error('Une URL est invalide.') }
  return url
}
const id = (value: unknown) => {
  const item = text(value, 70)
  if (!/^[a-zA-Z0-9_-]+$/.test(item)) throw new Error('Un identifiant doit utiliser des lettres, chiffres, tirets ou tirets bas.')
  return item
}

export function parseSiteContent(value: unknown): SiteContent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Données du site invalides.')
  const root = value as Record<string, unknown>
  const a = root.agency && typeof root.agency === 'object' ? root.agency as Record<string, unknown> : {}
  const payment = a.payment && typeof a.payment === 'object' ? a.payment as Record<string, unknown> : {}
  const mode = payment.mode === 'full' ? 'full' : 'deposit'
  const allowedModes = Array.isArray(payment.allowedModes) ? payment.allowedModes.filter(item => item === 'deposit' || item === 'full') as ('deposit' | 'full')[] : []
  if (!allowedModes.length || !allowedModes.includes(mode)) throw new Error('Modes de paiement invalides.')
  const depositPercent = positive(payment.depositPercent, true)
  if (depositPercent > 100) throw new Error('Le pourcentage d’acompte ne peut pas dépasser 100 %.')
  const phoneE164 = text(a.phoneE164, 18)
  const whatsapp = text(a.whatsapp, 18)
  if (!/^\d{9,15}$/.test(phoneE164) || !/^\d{9,15}$/.test(whatsapp)) throw new Error('Numéro de téléphone international invalide.')

  if (!Array.isArray(root.vehicles) || root.vehicles.length > 100) throw new Error('Liste de véhicules invalide.')
  const vehicleSlugs = new Set<string>()
  const vehicles = root.vehicles.map(item => {
    const v = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    const slug = id(v.slug)
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Le lien du véhicule doit utiliser des lettres minuscules, chiffres et tirets.')
    if (vehicleSlugs.has(slug)) throw new Error('Deux véhicules ont le même identifiant.')
    vehicleSlugs.add(slug)
    if (!['Citadine', 'Berline', 'SUV', 'Premium', 'Utilitaire'].includes(String(v.category))) throw new Error('Catégorie de véhicule invalide.')
    if (!['Manuelle', 'Automatique'].includes(String(v.transmission))) throw new Error('Transmission invalide.')
    if (!['Essence', 'Diesel', 'Hybride'].includes(String(v.fuel))) throw new Error('Carburant invalide.')
    const gallery = Array.isArray(v.gallery) ? v.gallery.map(src => safeUrl(src, true)) : []
    if (gallery.length > 12) throw new Error('Trop de photos pour un véhicule.')
    const primaryImage = safeUrl(v.image, true)
    if (!gallery.includes(primaryImage)) gallery.unshift(primaryImage)
    return {
      slug, brand:text(v.brand, 80), model:text(v.model, 80), category:v.category as SiteContent['vehicles'][number]['category'],
      transmission:v.transmission as SiteContent['vehicles'][number]['transmission'], fuel:v.fuel as SiteContent['vehicles'][number]['fuel'],
      seats:positive(v.seats), doors:positive(v.doors), luggage:positive(v.luggage, true), airConditioning:Boolean(v.airConditioning),
      price:positive(v.price), deposit:positive(v.deposit, true), includedKm:positive(v.includedKm, true), extraKm:positive(v.extraKm, true),
      image:primaryImage, gallery, description:localized(v.description, 3000), conditions:localized(v.conditions, 5000),
    }
  })
  if (!Array.isArray(root.pickupLocations) || root.pickupLocations.length < 1 || root.pickupLocations.length > 30) throw new Error('Lieux de prise en charge invalides.')
  const pickupLocations = root.pickupLocations.map(item => {
    const location = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    return { id:id(location.id), name:localized(location.name, 120), fee:positive(location.fee, true) }
  })
  if (!pickupLocations.some(item => item.id === 'agency') || new Set(pickupLocations.map(item => item.id)).size !== pickupLocations.length) throw new Error('Conservez le lieu « agency » et des identifiants uniques.')
  if (!Array.isArray(root.rentalOptions) || root.rentalOptions.length > 50) throw new Error('Options de location invalides.')
  const rentalOptions = root.rentalOptions.map(item => {
    const option = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    if (option.unit !== 'day' && option.unit !== 'booking') throw new Error('Unité d’option invalide.')
    return { id:id(option.id), name:localized(option.name, 120), price:positive(option.price, true), unit:option.unit as 'day'|'booking' }
  })
  if (new Set(rentalOptions.map(item => item.id)).size !== rentalOptions.length) throw new Error('Identifiants d’options en double.')
  if (!Array.isArray(root.discountTiers) || root.discountTiers.length > 20) throw new Error('Réductions longue durée invalides.')
  const discountTiers = root.discountTiers.map(item => {
    const tier = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    const minDays = Number(tier.minDays), percent = Number(tier.percent)
    if (!Number.isInteger(minDays) || minDays < 2 || minDays > 365 || !Number.isFinite(percent) || percent < 0 || percent > 90) throw new Error('Palier de réduction invalide.')
    return { minDays, percent }
  }).sort((x, y) => x.minDays - y.minDays)
  if (new Set(discountTiers.map(item => item.minDays)).size !== discountTiers.length) throw new Error('Paliers de réduction en double.')
  const copyRoot = root.copy && typeof root.copy === 'object' ? root.copy as Record<string, unknown> : {}
  const copy = {} as SiteContent['copy']
  for (const locale of locales) {
    const section = copyRoot[locale] && typeof copyRoot[locale] === 'object' ? copyRoot[locale] as Record<string, unknown> : {}
    copy[locale] = {}
    for (const key of editableCopyKeys) if (section[key] !== undefined && section[key] !== '') copy[locale][key] = text(section[key], 50000)
  }
  const reviews = Array.isArray(root.reviews) ? root.reviews.slice(0, 50).map(item => {
    const review = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    return { name:text(review.name, 120), quote:localized(review.quote, 1000) }
  }) : []
  return {
    agency: {
      name:text(a.name, 120), brand:text(a.brand, 120), city:text(a.city, 120), country:text(a.country, 120),
      phoneDisplay:text(a.phoneDisplay, 40), phoneE164, whatsapp, mapsUrl:safeUrl(a.mapsUrl), instagram:safeUrl(a.instagram), reviewsUrl:safeUrl(a.reviewsUrl),
      hours:localized(a.hours, 1000), photosNote:localized(a.photosNote, 1000),
      payment: { mode, allowedModes, depositPercent, providerName:text(payment.providerName, 120), enabledMethods:[], demo:false },
      logoUrl:safeUrl(a.logoUrl, true), aboutImageUrl:safeUrl(a.aboutImageUrl, true), address:text(a.address, 500), email:text(a.email, 160),
    }, vehicles, pickupLocations, rentalOptions, reviews, discountTiers, copy, legalApproved:Boolean(root.legalApproved),
  }
}
