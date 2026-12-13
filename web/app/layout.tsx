import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/space-grotesk'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import './globals.css'
import { SiteAnalytics } from '@/components/analytics/site-analytics'

export const metadata: Metadata = {
  title: { default: 'SwitchSignal', template: '%s · SwitchSignal' },
  description: 'Prove it before you pitch it. Evidence-first prospecting powered by Olostep.',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg', shortcut: '/icon.svg', apple: '/icon.svg' },
  manifest: '/manifest.webmanifest',
  openGraph: { title: 'SwitchSignal', description: 'Prove it before you pitch it. Powered by Olostep.', siteName: 'SwitchSignal', type: 'website' },
  twitter: { card: 'summary', title: 'SwitchSignal', description: 'Prove it before you pitch it. Powered by Olostep.' },
}

export const viewport: Viewport = { themeColor: '#06142f' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans antialiased">
        {children}
        <SiteAnalytics enabled={process.env.VERCEL === '1'} />
      </body>
    </html>
  )
}
