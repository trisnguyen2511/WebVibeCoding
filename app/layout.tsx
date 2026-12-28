// app/layout.tsx
import type { Metadata, Viewport } from 'next'
import { Inter, Space_Grotesk, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { CommandPalette } from '@/components/command-palette'
import { NavTracker } from '@/components/nav-tracker'
import { RegisterServiceWorker } from '@/components/register-service-worker'
import { UpdateToast } from '@/components/update-toast'
import { ThemeProvider } from '@/components/theme-provider'
import { Agentation } from 'agentation'

const inter = Inter({ subsets: ['latin', 'vietnamese'], variable: '--font-inter' })
const spaceGrotesk = Space_Grotesk({ subsets: ['latin', 'vietnamese'], variable: '--font-space-grotesk' })
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono' })

export const metadata: Metadata = {
  title: 'WebVibe Tools',
  description: 'Personal toolkit — calculators, converters, generators and more',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'WebVibe Tools',
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/icon-152x152.png', sizes: '152x152', type: 'image/png' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
  },
}

export const viewport: Viewport = {
  themeColor: '#7C3AED',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
        <ThemeProvider>
          <RegisterServiceWorker />
          <NavTracker />
          <CommandPalette />
          <UpdateToast />
          {children}
          {process.env.NEXT_PUBLIC_ENABLE_AGENTATION === 'true' && <Agentation />}
        </ThemeProvider>
      </body>
    </html>
  )
}
