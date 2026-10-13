'use client'
import { useEffect, useState } from 'react'
import { useSite } from '../site-provider'

export interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallHelp({ prompt, onDone }: { prompt: InstallPrompt | null; onDone: () => void }) {
  const { t } = useSite()
  const [ios, setIos] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
    setIos(!standalone && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)))
  }, [])
  async function install() {
    if (!prompt || busy) return
    setBusy(true)
    try { await prompt.prompt(); await prompt.userChoice } catch { /* Installation remains optional. */ }
    finally { setBusy(false); onDone() }
  }
  if (prompt) return <div className="client-install-help"><button type="button" disabled={busy} onClick={install}>{t('clientInstall')}</button></div>
  return ios ? <details className="client-install-help"><summary>{t('clientInstallIos')}</summary><p>{t('clientInstallIosHelp')}</p></details> : null
}
