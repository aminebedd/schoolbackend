'use client'

import { useLocale, useTranslations } from 'next-intl'
import { LOCALE_COOKIE, type Locale } from '@/i18n/config'

function setLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000`
  window.location.reload()
}

export function LanguageSwitcher() {
  const locale = useLocale()
  const t = useTranslations('components.languageSwitcher')

  return (
    <div
      className="flex items-center rounded-full border border-[var(--tint-08)] bg-[var(--surface-dropdown)] p-0.5 text-xs font-medium"
      role="group"
      aria-label={t('ariaLabel')}
    >
      <button
        type="button"
        onClick={() => setLocale('ar')}
        className={`rounded-full px-2.5 py-1 transition-colors ${
          locale === 'ar' ? 'bg-indigo-500 text-white' : 'text-[var(--fg-2)] hover:text-[var(--fg-1)]'
        }`}
        aria-pressed={locale === 'ar'}
      >
        عربي
      </button>
      <button
        type="button"
        onClick={() => setLocale('fr')}
        className={`rounded-full px-2.5 py-1 transition-colors ${
          locale === 'fr' ? 'bg-indigo-500 text-white' : 'text-[var(--fg-2)] hover:text-[var(--fg-1)]'
        }`}
        aria-pressed={locale === 'fr'}
      >
        Français
      </button>
    </div>
  )
}
