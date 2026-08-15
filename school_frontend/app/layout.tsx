import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
import { Tajawal } from 'next/font/google'
import Script from 'next/script'
import './globals.css'
import { Providers } from '@/components/providers'
import { ClientIntlProvider } from '@/components/ClientIntlProvider'
import { defaultLocale } from '@/i18n/config'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
const tajawal = Tajawal({ subsets: ['arabic'], weight: ['400', '500', '700'], variable: '--font-tajawal' })

export const metadata: Metadata = {
  title: 'ExcellenceSchool',
  description: 'Private School Management System',
}

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var theme = localStorage.getItem('theme') || 'dark';
    if (theme === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const dir = defaultLocale === 'ar' ? 'rtl' : 'ltr'

  return (
    <html lang={defaultLocale} dir={dir} className={`${geist.variable} ${tajawal.variable} h-full`} suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
      </head>
      <body className="h-full antialiased">
        <ClientIntlProvider>
          <Providers>{children}</Providers>
        </ClientIntlProvider>
      </body>
    </html>
  )
}
