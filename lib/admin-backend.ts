import { cookies } from 'next/headers'
import type { StaffRole, StaffUser } from './admin-types'

export const staffCookie = 'btm_staff_session'

const endpointDefaults = {
  login: '/auth/login', me: '/auth/me', logout: '/auth/logout',
  reservations: '/reservations', vehicles: '/vehicles', clients: '/clients',
  payments: '/payments', users: '/users',
} as const

type Endpoint = keyof typeof endpointDefaults

export class BackendError extends Error {
  constructor(message: string, public status = 502) { super(message) }
}

export function backendConfigured() { return Boolean(process.env.ADMIN_API_BASE_URL) }

export function backendEndpoint(key: Endpoint, id?: string) {
  const setting = process.env[`ADMIN_${key.toUpperCase()}_PATH`]
  const path = setting || endpointDefaults[key]
  return `${path}${id ? `/${encodeURIComponent(id)}` : ''}`
}

export async function backendFetch(path: string, token?: string, init?: RequestInit) {
  const base = process.env.ADMIN_API_BASE_URL?.replace(/\/$/, '')
  if (!base) throw new BackendError('L’API de gestion n’est pas configurée.', 503)
  try {
    return await fetch(`${base}${path.startsWith('/') ? path : `/${path}`}`, {
      ...init, cache:'no-store',
      headers: { Accept:'application/json', ...(init?.body ? { 'Content-Type':'application/json' } : {}), ...(token ? { Authorization:`Bearer ${token}` } : {}), ...init?.headers },
    })
  } catch {
    throw new BackendError('Impossible de joindre l’API de gestion.', 502)
  }
}

export async function backendJson(response: Response) {
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const message = body && typeof body === 'object' && typeof body.message === 'string' ? body.message : 'La demande a été refusée par le serveur.'
    throw new BackendError(message, response.status)
  }
  return body
}

function normalizeRole(value: unknown): StaffRole | null {
  const role = String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (['owner','proprietaire','admin'].includes(role)) return 'owner'
  if (['receptionist','receptionniste','reception'].includes(role)) return 'receptionist'
  return null
}

export function normalizeUser(payload: unknown): StaffUser | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  const nested = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : root
  const user = nested.user && typeof nested.user === 'object' ? nested.user as Record<string, unknown> : nested
  const role = normalizeRole(user.role ?? (Array.isArray(user.roles) ? user.roles[0] : undefined))
  if (!role) return null
  return {
    id: String(user.id ?? user._id ?? ''),
    name: String(user.name ?? user.fullName ?? user.nom ?? user.email ?? 'Utilisateur'),
    email: String(user.email ?? ''),
    role,
    source:'backend',
  }
}

export function extractToken(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  const data = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : root
  const token = data.accessToken ?? data.access_token ?? data.token
  return typeof token === 'string' && token ? token : null
}

export async function sessionFromToken(token: string): Promise<StaffUser> {
  const response = await backendFetch(backendEndpoint('me'), token)
  const payload = await backendJson(response)
  const user = normalizeUser(payload)
  if (!user) throw new BackendError('Rôle utilisateur inconnu ou non autorisé.', 403)
  return user
}

export async function currentStaff(): Promise<{ token: string; user: StaffUser }> {
  if (!backendConfigured()) throw new BackendError('L’API de gestion n’est pas configurée.', 503)
  const token = (await cookies()).get(staffCookie)?.value
  if (!token) throw new BackendError('Connexion requise.', 401)
  return { token, user: await sessionFromToken(token) }
}

export function publicError(error: unknown) {
  if (error instanceof BackendError) return Response.json({ message:error.message }, { status:error.status })
  return Response.json({ message:'Une erreur inattendue est survenue.' }, { status:500 })
}

export function validOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return true
  const allowed = new Set<string>()
  const add = (value:string|undefined|null) => {
    if (!value) return
    try {
      const url = new URL(value)
      if (url.protocol === 'http:' || url.protocol === 'https:') allowed.add(url.origin)
    } catch {}
  }
  const first = (value:string|null) => value?.split(',')[0]?.trim() || ''
  const requestUrl = new URL(request.url)
  add(requestUrl.origin)

  const forwardedProto = first(request.headers.get('x-forwarded-proto')).replace(/:$/, '')
  const protocol = forwardedProto === 'http' || forwardedProto === 'https'
    ? forwardedProto
    : requestUrl.protocol.replace(':', '')
  const host = first(request.headers.get('host'))
  if (host && !/[\\/@\s]/.test(host)) add(`${protocol}://${host}`)

  // Vercel terminates TLS before the Next.js server. request.url may therefore
  // contain an internal origin while these platform values retain the public
  // deployment address seen by the browser.
  if (process.env.VERCEL === '1') {
    const forwardedHost = first(request.headers.get('x-forwarded-host'))
    if (forwardedHost && !/[\\/@\s]/.test(forwardedHost)) add(`${protocol}://${forwardedHost}`)
    add(process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
  }

  try { return allowed.has(new URL(origin).origin) }
  catch { return false }
}

export function unwrapList(payload: unknown) {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') throw new BackendError('Format de liste non reconnu dans la réponse de l’API.', 502)
  const data = payload as Record<string, unknown>
  if (Array.isArray(data.items)) return data.items
  if (Array.isArray(data.results)) return data.results
  if (Array.isArray(data.data)) return data.data
  if (data.data && typeof data.data === 'object') return unwrapList(data.data)
  throw new BackendError('Format de liste non reconnu dans la réponse de l’API.', 502)
}
