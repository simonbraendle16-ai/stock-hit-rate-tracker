import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { Toaster } from '@/components/ui/sonner'
import { AppBackdrop } from '@/components/app-backdrop'
import './globals.css'

// Reference font, served locally; no Google Fonts request at runtime.
const inter = localFont({variable: '--font-inter', display: 'swap', src: [
  {path: './fonts/inter-400.ttf', weight: '400'},
  {path: './fonts/inter-500.ttf', weight: '500'},
  {path: './fonts/inter-600.ttf', weight: '600'},
  {path: './fonts/inter-700.ttf', weight: '700'},
]})

// Institutionelles Terminal: IBM-Plex-Superfamilie — eine Vision, drei Rollen.
// Serif = Titel & Hero-Zahlen (Gravitas), Sans = UI/Text, Mono = Daten/Kurse.
const plexSerif = localFont({
  variable: '--font-plex-serif',
  display: 'swap',
  src: [
    { path: './fonts/ibm-plex-serif-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-serif-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/ibm-plex-serif-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/ibm-plex-serif-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
})
const plexSans = localFont({
  variable: '--font-plex-sans',
  display: 'swap',
  src: [
    { path: './fonts/ibm-plex-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/ibm-plex-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/ibm-plex-sans-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
})
const plexMono = localFont({
  variable: '--font-plex-mono',
  display: 'swap',
  src: [
    { path: './fonts/ibm-plex-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/ibm-plex-mono-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
})

export const metadata: Metadata = {
  title: 'The Trading Desk',
  description:
    'Plane Trades nach Elliott-Wellen, führe sie diszipliniert nach Mark Douglas aus und tracke Disziplin-Score, Trefferquote und Erwartungswert.',
  icons: {
    icon: [
      { url: '/desk-icon.png', sizes: '64x64', type: 'image/png' },
      { url: '/desk-icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: '/desk-apple.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="de"
      className={`dark ${inter.variable} ${plexSerif.variable} ${plexSans.variable} ${plexMono.variable} bg-background`}
    >
      <body className="font-sans antialiased">
        <AppBackdrop />
        {children}
        <Toaster richColors position="top-center" />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
