import type { Vehicle } from '@/lib/site-data'
import type { Database } from '@/types/database.types'

export type PublicVehicleRow = Pick<
  Database['public']['Tables']['vehicles']['Row'],
  'slug' | 'brand' | 'model' | 'category' | 'transmission' | 'fuel' |
  'seats' | 'doors' | 'luggage' | 'air_conditioning' | 'daily_rate' |
  'security_deposit' | 'included_km' | 'extra_km_rate' | 'image_url' |
  'description_fr' | 'description_en' | 'description_ar' | 'conditions_fr' |
  'conditions_en' | 'conditions_ar'
>

const fallbackConditions = {
  fr: 'Kilométrage, assurance et caution à confirmer par l’agence.',
  en: 'Mileage, insurance and deposit must be confirmed by the agency.',
  ar: 'يجب تأكيد المسافة والتأمين والوديعة من الوكالة.',
}

export function mapPublicVehicle(row: PublicVehicleRow): Vehicle {
  const image = row.image_url || '/icon.svg'
  return {
    slug: row.slug,
    brand: row.brand,
    model: row.model,
    category: row.category,
    transmission: row.transmission === 'automatic' ? 'Automatique' : 'Manuelle',
    fuel: row.fuel === 'gasoline' ? 'Essence' : row.fuel === 'diesel' ? 'Diesel' : row.fuel === 'electric' ? 'Électrique' : 'Hybride',
    seats: row.seats,
    doors: row.doors,
    luggage: row.luggage,
    airConditioning: row.air_conditioning,
    price: row.daily_rate,
    deposit: row.security_deposit,
    includedKm: row.included_km,
    extraKm: row.extra_km_rate,
    image,
    gallery: [image],
    description: {
      fr: row.description_fr || `${row.brand} ${row.model}`,
      en: row.description_en || `${row.brand} ${row.model}`,
      ar: row.description_ar || `${row.brand} ${row.model}`,
    },
    conditions: {
      fr: row.conditions_fr || fallbackConditions.fr,
      en: row.conditions_en || fallbackConditions.en,
      ar: row.conditions_ar || fallbackConditions.ar,
    },
  }
}

export const publicVehicleSelect = 'slug, brand, model, category, transmission, fuel, seats, doors, luggage, air_conditioning, daily_rate, security_deposit, included_km, extra_km_rate, image_url, description_fr, description_en, description_ar, conditions_fr, conditions_en, conditions_ar'
