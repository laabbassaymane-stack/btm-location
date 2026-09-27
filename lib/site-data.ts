export type Locale = 'fr' | 'en' | 'ar'
export type Localized = Record<Locale, string>
export type Vehicle = {
  slug: string; brand: string; model: string; category: 'Citadine' | 'Berline' | 'SUV' | 'Premium' | 'Utilitaire'
  transmission: 'Manuelle' | 'Automatique'; fuel: 'Essence' | 'Diesel' | 'Hybride'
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

const desc = (fr: string, en: string, ar: string): Localized => ({ fr, en, ar })
const standard = desc('Kilométrage, assurance et caution indicatifs. Conditions finales à confirmer par l’agence.', 'Mileage, insurance and deposit are indicative. Final terms must be confirmed by the agency.', 'عدد الكيلومترات والتأمين والوديعة إرشادية. تؤكد الوكالة الشروط النهائية.')
const image = (name: string) => `/fleet/${name}`

// Démonstration : ces modèles et tarifs ne constituent pas une flotte ni une disponibilité réelle.
export const vehicles: Vehicle[] = [
  { slug:'hyundai-accent', brand:'Hyundai', model:'Accent', category:'Berline', transmission:'Automatique', fuel:'Essence', seats:5, doors:4, luggage:2, airConditioning:true, price:390, deposit:3000, includedKm:200, extraKm:2, image:image('hyundai-accent.jpeg'), gallery:[image('hyundai-accent.jpeg')], description:desc('Une berline compacte et confortable pour Casablanca et les trajets professionnels.','A comfortable compact saloon for Casablanca and business travel.','سيارة سيدان مريحة للتنقل في الدار البيضاء ورحلات العمل.'), conditions:standard },
  { slug:'dacia-duster', brand:'Dacia', model:'Duster', category:'SUV', transmission:'Manuelle', fuel:'Diesel', seats:5, doors:5, luggage:3, airConditioning:true, price:520, deposit:4000, includedKm:200, extraKm:2.5, image:image('duster-white.png'), gallery:[image('duster-white.png')], description:desc('Un SUV polyvalent, idéal pour les escapades et les longs trajets.','A versatile SUV for getaways and longer trips.','سيارة رياضية متعددة الاستخدامات للرحلات الطويلة.'), conditions:standard },
  { slug:'dacia-logan', brand:'Dacia', model:'Logan', category:'Berline', transmission:'Manuelle', fuel:'Diesel', seats:5, doors:4, luggage:3, airConditioning:true, price:320, deposit:2500, includedKm:200, extraKm:2, image:image('logan-white.png'), gallery:[image('logan-white.png')], description:desc('Une berline pratique avec un coffre généreux.','A practical saloon with generous luggage space.','سيارة سيدان عملية بصندوق أمتعة واسع.'), conditions:standard },
  { slug:'peugeot-208', brand:'Peugeot', model:'208', category:'Citadine', transmission:'Automatique', fuel:'Essence', seats:5, doors:5, luggage:2, airConditioning:true, price:570, deposit:4000, includedKm:200, extraKm:2.5, image:image('peugeot-208.jpeg'), gallery:[image('peugeot-208.jpeg')], description:desc('Une citadine élégante et maniable, à l’aise en ville comme sur route.','A stylish, agile compact car for city streets and longer drives.','سيارة مدمجة أنيقة وسهلة القيادة داخل المدينة وعلى الطريق.'), conditions:standard },
  { slug:'volkswagen-touareg', brand:'Volkswagen', model:'Touareg', category:'Premium', transmission:'Automatique', fuel:'Diesel', seats:5, doors:5, luggage:4, airConditioning:true, price:1100, deposit:9000, includedKm:200, extraKm:4, image:image('touareg.jpeg'), gallery:[image('touareg.jpeg')], description:desc('L’espace et le confort d’un grand SUV pour vos déplacements exigeants.','Space and comfort in a large SUV for demanding journeys.','رحابة وراحة سيارة SUV كبيرة لرحلاتك المهمة.'), conditions:standard },
  { slug:'volkswagen-golf', brand:'Volkswagen', model:'Golf', category:'Citadine', transmission:'Automatique', fuel:'Essence', seats:5, doors:5, luggage:2, airConditioning:true, price:490, deposit:3500, includedKm:200, extraKm:2.5, image:image('golf.jpeg'), gallery:[image('golf.jpeg')], description:desc('Une compacte agréable en ville comme sur route.','A compact car at ease in town and on the road.','سيارة مدمجة مناسبة للمدينة والطريق.'), conditions:standard },
  { slug:'renault-express', brand:'Renault', model:'Express', category:'Utilitaire', transmission:'Manuelle', fuel:'Diesel', seats:2, doors:4, luggage:6, airConditioning:true, price:420, deposit:3500, includedKm:200, extraKm:2.5, image:image('express.jpeg'), gallery:[image('express.jpeg')], description:desc('Une solution utile pour les déplacements professionnels et le transport léger.','A useful option for professional trips and light transport.','خيار مناسب للعمل والنقل الخفيف.'), conditions:standard },
  { slug:'hyundai-tucson', brand:'Hyundai', model:'Tucson', category:'SUV', transmission:'Automatique', fuel:'Hybride', seats:5, doors:5, luggage:3, airConditioning:true, price:690, deposit:5000, includedKm:200, extraKm:3, image:image('tucson.jpeg'), gallery:[image('tucson.jpeg')], description:desc('Un SUV spacieux et raffiné pour les familles et les voyages.','A spacious, refined SUV for families and travel.','سيارة رياضية واسعة وأنيقة للعائلات والسفر.'), conditions:standard },
]

export const vehicleSlugAliases: Record<string, string> = {
  'toyota-yaris': 'hyundai-accent',
  'peugeot-2008': 'peugeot-208',
}

export const categories = ['Citadine','Berline','SUV','Premium','Utilitaire'] as const
export const reviews: { name:string; quote:Localized }[] = [] // Renseigner uniquement des avis vérifiés.
export const vehicleAlt = (vehicle: Vehicle, locale: Locale) => `${vehicle.brand} ${vehicle.model}, ${locale === 'fr' ? 'voiture blanche vue de profil' : locale === 'en' ? 'white car, side view' : 'سيارة بيضاء من الجانب'}`

