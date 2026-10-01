import { agency, pickupLocations, rentalOptions, reviews, vehicles, type Locale, type Localized, type Vehicle } from './site-data'
import { dictionary, type TranslationKey } from './i18n'

export type PickupLocation = (typeof pickupLocations)[number]
export type RentalOption = { id: string; name: Localized; price: number; unit: 'day' | 'booking' }
export type DiscountTier = { minDays: number; percent: number }
export type SiteContent = {
  agency: typeof agency & { logoUrl: string; aboutImageUrl: string; address: string; email: string }
  vehicles: Vehicle[]
  pickupLocations: PickupLocation[]
  rentalOptions: RentalOption[]
  reviews: typeof reviews
  discountTiers: DiscountTier[]
  copy: Record<Locale, Partial<Record<TranslationKey, string>>>
  legalApproved: boolean
}

export const defaultSiteContent: SiteContent = {
  agency: { ...agency, logoUrl: '/btm-drive-logo.jpg', aboutImageUrl: '/btm-drive-logo.jpg', address: 'Casablanca, Maroc', email: '' },
  vehicles,
  pickupLocations,
  rentalOptions,
  reviews,
  discountTiers: [],
  copy: { fr: {}, en: {}, ar: {} },
  legalApproved: false,
}

export function contentText(content: SiteContent, locale: Locale, key: TranslationKey) {
  return content.copy[locale]?.[key] || dictionary[locale][key]
}

export const editableCopyKeys = Object.keys(dictionary.fr) as TranslationKey[]

export function discountedEstimate(base: number, days: number, tiers: DiscountTier[]) {
  const tier = [...tiers].filter(item => days >= item.minDays).sort((a, b) => b.minDays - a.minDays)[0]
  const percent = tier?.percent ?? 0
  return { discountPercent: percent, discountDh: Math.round(base * percent / 100), rentalDh: base - Math.round(base * percent / 100) }
}
