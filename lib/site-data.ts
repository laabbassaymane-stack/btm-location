export type Locale = 'fr' | 'en' | 'ar'
export type Localized = Record<Locale, string>
export type Vehicle = {
  slug: string; brand: string; model: string; category: string
  transmission: 'Manuelle' | 'Automatique'; fuel: 'Essence' | 'Diesel' | 'Hybride' | 'Électrique'
  seats: number; doors: number; luggage: number; airConditioning: boolean
  price: number; deposit: number; includedKm: number; extraKm: number
  image: string; gallery: string[]; description: Localized; conditions: Localized
}

// Coordonnées confirmées par le propriétaire. Les horaires restent à renseigner.
export const agency = {
  name: 'BTM-CAR', brand: 'BTM DRIVE', city: 'Casablanca', country: 'Maroc', phoneDisplay: '06 90 92 02 02',
  phoneE164: '212690920202', whatsapp: '212690920202',
  mapsUrl: 'https://maps.app.goo.gl/xeSchDFvKXCU5F436?g_st=iw',
  instagram: 'https://www.instagram.com/btm_drive?stkn=MWFvanhrMHAybG80dQ%3D%3D&utm_source=qr',
  reviewsUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJR52qsIHLpw0RoQAv60aup3g',
  hours: { fr: 'Horaires à confirmer avec l’agence', en: 'Hours to be confirmed with the agency', ar: 'يرجى تأكيد ساعات العمل مع الوكالة' },
  payment: { mode: 'deposit' as 'deposit' | 'full', allowedModes: ['deposit','full'] as ('deposit' | 'full')[], depositPercent: 30, providerName: '', enabledMethods: [] as string[], demo: true },
  photosNote: { fr: 'Photos illustratives fournies. Modèles, tarifs et caractéristiques à confirmer avec l’agence.', en: 'Supplied illustrative photos. Models, rates and specifications must be confirmed by the agency.', ar: 'صور توضيحية مقدمة. يجب تأكيد الطرازات والأسعار والمواصفات مع الوكالة.' },
}

export const pickupLocations = [
  { id: 'agency', name: { fr: 'Agence à Casablanca', en: 'Casablanca agency', ar: 'الوكالة في الدار البيضاء' }, fee: 0 },
  { id: 'airport', name: { fr: 'Aéroport Mohammed V', en: 'Mohammed V Airport', ar: 'مطار محمد الخامس' }, fee: 150 },
  { id: 'delivery', name: { fr: 'Livraison à une adresse', en: 'Delivery to an address', ar: 'التوصيل إلى عنوان' }, fee: 120 },
]

export const rentalOptions = [
  { id: 'childSeat', name: { fr: 'Siège enfant', en: 'Child seat', ar: 'مقعد طفل' }, price: 40, unit: 'day' as const },
  { id: 'additionalDriver', name: { fr: 'Conducteur supplémentaire', en: 'Additional driver', ar: 'سائق إضافي' }, price: 50, unit: 'day' as const },
]

export const vehicleSlugAliases: Record<string, string> = {
  'toyota-yaris': 'hyundai-accent',
  'peugeot-2008': 'peugeot-208',
}

export const reviews: { name:string; quote:Localized }[] = [] // Renseigner uniquement des avis vérifiés.
export const vehicleAlt = (vehicle: Vehicle, locale: Locale) => `${vehicle.brand} ${vehicle.model}, ${locale === 'fr' ? 'voiture blanche vue de profil' : locale === 'en' ? 'white car, side view' : 'سيارة بيضاء من الجانب'}`

