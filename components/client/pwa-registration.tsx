'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { InstallHelp, type InstallPrompt } from './install-help'

export function PwaRegistration() {
  const path = usePathname()
  const sensitive = /^\/(reservation|gestion|agency)(\/|$)/.test(path)
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  useEffect(() => {
    const icon = document.createElement('link')
    icon.rel = 'apple-touch-icon'
    icon.href = '/pwa/apple-touch-icon.png'
    icon.setAttribute('sizes', '180x180')
    document.head.appendChild(icon)
    return () => icon.remove()
  }, [])
  useEffect(() => {
    const capture = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt) }
    const installed = () => setPrompt(null)
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', installed)
    }
  }, [])
  useEffect(() => {
    if (sensitive || !('serviceWorker' in navigator)) return
    // Default lifecycle: a waiting worker never forces activation or reload.
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => { /* Public site remains usable. */ })
  }, [sensitive])
  return sensitive ? null : <InstallHelp prompt={prompt} onDone={() => setPrompt(null)} />
}
