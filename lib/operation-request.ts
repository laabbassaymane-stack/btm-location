// Client-safe: no credentials, environment reads or automatic mutation retries.
export class OperationRequestError extends Error {
  constructor(message: string, readonly uncertain = false) {
    super(message)
    this.name = 'OperationRequestError'
  }
}

export async function operationRequest<T>(url: string, init?: RequestInit, timeoutMs = 30_000): Promise<T> {
  const writes = !['GET', 'HEAD'].includes((init?.method ?? 'GET').toUpperCase())
  const controller = new AbortController()
  const interrupted = () => new OperationRequestError(writes
    ? 'Réponse interrompue : résultat non confirmé. Vérifiez le dossier avant toute nouvelle tentative. Aucun renvoi automatique.'
    : 'Chargement interrompu. Utilisez Actualiser pour relire les données enregistrées.', writes)
  const abort = () => controller.abort()
  if (init?.signal?.aborted) abort()
  else init?.signal?.addEventListener('abort', abort, {once: true})
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(interrupted()); controller.abort() }, timeoutMs)
  })
  try {
    const request = async () => {
      const response = await fetch(url, {...init, cache: 'no-store', signal: controller.signal})
      let payload: unknown
      try { payload = await response.json() }
      catch { throw new OperationRequestError(response.ok
        ? interrupted().message
        : 'Réponse du serveur illisible. Vérifiez le dossier avant de réessayer.', writes) }
      if (response.ok && (payload === null || typeof payload !== 'object')) throw interrupted()
      if (!response.ok) {
        const message = payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
          ? payload.message : 'Opération refusée. Vérifiez les informations du dossier.'
        throw new OperationRequestError(message)
      }
      return payload as T
    }
    return await Promise.race([request(), deadline])
  } catch (error) {
    if (error instanceof OperationRequestError) throw error
    throw interrupted()
  } finally {
    clearTimeout(timer)
    init?.signal?.removeEventListener('abort', abort)
  }
}

// A failed list refresh must not turn a confirmed save into an apparent failure.
export async function commitOperation<T>(write: () => Promise<T>, onSaved: (record: T) => void, refresh: () => Promise<void>) {
  const record = await write()
  onSaved(record)
  try { await refresh(); return {record, refreshFailed: false} }
  catch { return {record, refreshFailed: true} }
}
