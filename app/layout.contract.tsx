import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import './gestion/admin.css'
import './gestion/carbone.css'
import './contracts.css'

const displayFont = localFont({ src: '../node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff2', variable: '--font-display', display: 'swap' })
const bodyFont = localFont({
  src: [
    { path: '../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2', weight: '400' },
    { path: '../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2', weight: '600' },
  ],
  variable: '--font-body', display: 'swap',
})

export const metadata: Metadata = {
  title: 'Contrats · BTM DRIVE',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b0b0d' }
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="fr" className={`${bodyFont.variable} ${displayFont.variable}`}><body><div className="admin-root">{children}</div></body></html>
}
