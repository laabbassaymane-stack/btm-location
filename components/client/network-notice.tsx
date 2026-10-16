'use client'
import { useEffect, useState } from 'react'
import { useSite } from '../site-provider'

export function NetworkNotice() {
  const { t } = useSite()
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return <div role="status" aria-live="polite" className={offline ? 'client-network-notice' : undefined}>{offline ? t('clientOffline') : null}</div>
}
