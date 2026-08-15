'use client'
import { Sun, Moon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useTheme } from '@/components/theme-provider'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const t = useTranslations('components.themeToggle')
  return (
    <button
      onClick={toggleTheme}
      className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors"
      style={{
        background: 'var(--tint-05)',
        border: '1px solid var(--tint-08)',
      }}
      aria-label={t('ariaLabel')}
      title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
    >
      {theme === 'dark'
        ? <Sun className="w-4 h-4 text-fg-1" />
        : <Moon className="w-4 h-4 text-fg-1" />
      }
    </button>
  )
}
