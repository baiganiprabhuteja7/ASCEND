import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import '@/styles/globals.css'

export const metadata: Metadata = {
  title: 'ASCEND — Turn Goals Into Growth',
  description:
    'Personal growth, deterministic goal roadmaps, capacity-aware scheduling, and skill development.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
