export const locales = ['ar', 'fr'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'ar'
export const LOCALE_COOKIE = 'locale'
