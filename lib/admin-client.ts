import { boundedJsonRequest } from './bounded-request'
import type {
  StaffAccount,
  StaffClient,
  StaffPayment,
  StaffReservation,
  StaffUser,
  StaffVehicle,
  VehicleFormInput,
  VehicleUpdateInput,
} from './admin-types'
import type { StaffBookingConfig, StaffBookingInput, StaffBookingQuote } from './staff-booking'
import type { AmendmentInput, AmendmentCurrent, AmendmentReview } from './reservation-amendment'

export class AdminRequestError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

async function request<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const {response,body} = await boundedJsonRequest(`/api/gestion/${path}`, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })

  if (!response.ok) {
    throw new AdminRequestError(
      body.message || 'Le serveur est indisponible. Réessayez.',
      response.status
    )
  }

  return body as T
}

export const adminClient = {
  paymentAdjustments: () => request<import('./payment-adjustment').PaymentAdjustment[]>('payment-adjustments'),
  managePaymentAdjustment: (input:import('./payment-adjustment').AdjustmentRequest|import('./payment-adjustment').AdjustmentDecision) => request<{id:string}>('payment-adjustments',{method:'POST',body:JSON.stringify(input)}),
  franchiseAssurance: (id:string) => request<import('./franchise-assurance').GuaranteeData>(`franchise-assurance?reservation=${encodeURIComponent(id)}`),
  manageFranchiseAssurance: (input:import('./franchise-assurance').GuaranteeInput) => request<{id:string}>('franchise-assurance',{method:'POST',body:JSON.stringify(input)}),
  amendment: (id:string) => request<{current:AmendmentCurrent}>(`reservations?id=${encodeURIComponent(id)}`),
  amendmentAvailability: (id:string,start:string,end:string,signal:AbortSignal) => request<{availability:Record<string,boolean>}>(`reservations?${new URLSearchParams({id,pickupAt:start,returnAt:end})}`,{signal}),
  previewAmendment: (input:AmendmentInput) => request<AmendmentReview>('reservations',{method:'PATCH',body:JSON.stringify({...input,preview:true})}),
  saveAmendment: (input:AmendmentInput,review:AmendmentReview) => request<{id:string}>('reservations',{method:'PATCH',body:JSON.stringify({...input,review})}),
  reservationConfig: () => request<StaffBookingConfig>('reservations'),
  quoteReservation: (input: StaffBookingInput) => request<{quote:StaffBookingQuote}>('reservations', { method:'POST',body:JSON.stringify({...input,preview:true}) }),
  createReservation: (input: StaffBookingInput, quote: StaffBookingQuote) => request<{id:string;reference:string;status:string}>('reservations', { method:'POST',body:JSON.stringify({...input,quote}) }),
  session: () =>
    request<{ user: StaffUser }>('session'),

  login: (email: string, password: string) =>
    request<{ user: StaffUser }>('login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    request<{ ok: boolean }>('logout', {
      method: 'POST',
    }),

  reservations: () =>
    request<StaffReservation[]>('data/reservations'),

  updateReservation: (
    id: string,
    patch: Partial<Pick<StaffReservation, 'status' | 'notes'>>
  ) =>
    request<StaffReservation>(
      `data/reservations/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  vehicles: () =>
    request<StaffVehicle[]>('data/vehicles'),

  createVehicle: (input: VehicleFormInput) =>
    request<{ id: string }>('data/vehicles', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateVehicle: (
    id: string,
    patch: VehicleUpdateInput
  ) =>
    request<{ id: string }>(
      `data/vehicles/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  clients: () =>
    request<StaffClient[]>('data/clients'),

  payments: () =>
    request<StaffPayment[]>('payments'),

  paymentAudit: (id:string) => request<import('./manual-payment').PaymentAudit[]>(`payments?audit=${encodeURIComponent(id)}`),
  collectPayment: (input:ReturnType<typeof import('./manual-payment').parseManualPayment>) => request<{id:string;status:string}>('payments',{method:'POST',body:JSON.stringify(input)}),
  verifyTransfer: (id:string,accept:boolean,reason:string) => request<{id:string}>('payments',{method:'PATCH',body:JSON.stringify({id,accept,reason})}),

  accounts: () =>
    request<StaffAccount[]>('data/users'),

  inviteStaff: (name: string, email: string) =>
    request<{ accountId: string; setupUrl: string; expiresAt: string }>(
      'team/invitations',
      {
        method: 'POST',
        body: JSON.stringify({ name, email }),
      }
    ),

  updateStaff: (
    id: string,
    action: 'suspend' | 'reactivate' | 'revoke_invitation' | 'renew_invitation' | 'reset_access',
    reason?: string
  ) =>
    request<{ ok?: boolean; setupUrl?: string }>(
      `team/accounts/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action, reason }),
      }
    ),

  activateStaff: (password: string) =>
    request<{ ok: boolean }>('team/activate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
}
