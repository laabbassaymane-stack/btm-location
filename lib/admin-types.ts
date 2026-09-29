export type StaffRole = 'owner' | 'receptionist'

export type StaffUser = {
  id: string
  name: string
  email: string
  role: StaffRole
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
  pickupLocation: string
  returnLocation: string
  status: BookingStatus
  paymentStatus: PaymentStatus
  totalDh: number
  paidDh: number
  notes: string
}

export type StaffVehicle = {
  id: string
  brand: string
  model: string
  registration: string
  category: string
  dailyPriceDh: number
  status: 'available' | 'reserved' | 'rented' | 'maintenance' | 'inactive'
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
  return value && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('fr-MA', { dateStyle: 'medium', timeStyle: 'short' }).format(date) : '—'
}
