export type StaffRole = 'owner' | 'receptionist'

export type StaffUser = {
  id: string
  name: string
  email: string
  role: StaffRole
  source?: 'cms' | 'backend'
}

export type BookingStatus = 'requested' | 'confirmed' | 'active' | 'completed' | 'cancelled'
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'pending' | 'refunded'

export type StaffReservation = {
  id: string
  reference: string
  clientName: string
  clientPhone: string
  vehicleName: string
  startAt: string
  endAt: string
  startLabel: string
  endLabel: string
  startDay: string
  endDay: string
  pickupLocation: string
  returnLocation: string
  status: BookingStatus
  paymentStatus: PaymentStatus
  totalDh: number
  paidDh: number
  notes: string
}

export type VehicleFuel =
  | 'gasoline'
  | 'diesel'
  | 'hybrid'
  | 'electric'

export type VehicleTransmission =
  | 'manual'
  | 'automatic'

export type VehicleOperationalStatus =
  | 'active'
  | 'maintenance'
  | 'inactive'

export type VehicleDisplayStatus =
  | 'available'
  | 'reserved'
  | 'rented'
  | 'maintenance'
  | 'inactive'

export type StaffVehicle = {
  id: string
  brand: string
  model: string
  registration: string
  category: string
  dailyPriceDh: number
  securityDepositDh: number
  includedKm: number
  extraKmPriceDh: number
  transmission: VehicleTransmission
  fuel: VehicleFuel
  seats: number
  doors: number
  luggage: number
  airConditioning: boolean
  productionYear: number | null
  color: string
  imageUrl: string
  descriptionFr: string
  descriptionEn: string
  conditionsFr: string
  conditionsEn: string
  operationalStatus: VehicleOperationalStatus
  status: VehicleDisplayStatus
  isDemo: boolean
}
export type VehicleFormInput = Omit<
  StaffVehicle,
  'id' | 'status' | 'isDemo'
>

export type VehicleUpdateInput =
  Partial<VehicleFormInput> & {
    status?: VehicleDisplayStatus
  }
export type StaffClient = {
  id: string
  name: string
  phone: string
  email?: string
  reservationCount: number
}
export type StaffPayment = {
  id: string
  reservationId?: string
  reference?: string
  notes?: string
  recordedBy?: string
  verifiedAt?: string | null
  dateLabel?: string
  verifiedLabel?: string | null
  verifiable?: boolean
  isDemo?: boolean
  hasReceipt?: boolean
  direction: 'payment' | 'refund'
  reservationReference: string
  amountDh: number
  date: string
  method: string
  status: 'pending' | 'validated' | 'refused' | 'refunded'
  source: 'manual' | 'online'
}

export type StaffAccount = {
  id: string
  name: string
  email: string
  role: StaffRole
  active: boolean
  status: 'invited' | 'active' | 'suspended' | 'expired' | 'revoked'
  invitationExpiresAt?: string
}

export const bookingStatusLabel: Record<BookingStatus, string> = {
  requested: 'Demande', confirmed: 'Confirmée', active: 'En location', completed: 'Terminée', cancelled: 'Annulée',
}

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  unpaid: 'Non payé', partial: 'Partiel', paid: 'Payé', pending: 'À vérifier', refunded: 'Remboursé',
}

export const vehicleStatusLabel: Record<StaffVehicle['status'], string> = {
  available: 'Disponible',
  reserved: 'Réservé',
  rented: 'Loué',
  maintenance: 'Maintenance',
  inactive: 'Inactif',
}

export const moneyDh = (amount: number) => Number.isFinite(amount) ? `${new Intl.NumberFormat('fr-MA').format(amount)} DH` : '—'
export const dateTime = (value: string) => {
  const date = new Date(value)
  return value && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('fr-MA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Casablanca' }).format(date) : '—'
}
