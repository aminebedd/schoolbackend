import { getRequestConfig } from 'next-intl/server'
import { defaultLocale, locales, type Locale } from './config'

export default getRequestConfig(async ({ requestLocale }) => {
  let locale: Locale = defaultLocale
  try {
    const requested = await requestLocale
    if (locales.includes(requested as Locale)) locale = requested as Locale
  } catch {
    // ENVIRONMENT_FALLBACK in SSG context — use defaultLocale
  }
  return {
    locale,
    timeZone: 'Africa/Algiers',
    messages: (await import(`../messages/${locale}.json`)).default,
  }
})
