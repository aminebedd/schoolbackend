'use client'
import { useState, useEffect } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { defaultLocale, locales, type Locale, LOCALE_COOKIE } from '@/i18n/config'
import arMessages from '@/messages/ar.json'
import frMessages from '@/messages/fr.json'

const messagesMap: Record<Locale, Record<string, unknown>> = {
  ar: arMessages as Record<string, unknown>,
  fr: frMessages as Record<string, unknown>,
}

function getLocaleFromCookie(): Locale {
  if (typeof document === 'undefined') return defaultLocale
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`))
  const stored = match?.[1] as Locale | undefined
  return stored && locales.includes(stored) ? stored : defaultLocale
}

export function ClientIntlProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>(defaultLocale)

  useEffect(() => {
    const detected = getLocaleFromCookie()
    setLocale(detected)
    document.documentElement.lang = detected
    document.documentElement.dir = detected === 'ar' ? 'rtl' : 'ltr'
  }, [])

  return (
    <NextIntlClientProvider locale={locale} messages={messagesMap[locale]} timeZone="Africa/Algiers">
      {children}
    </NextIntlClientProvider>
  )
}
