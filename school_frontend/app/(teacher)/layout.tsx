import { Sidebar } from '@/components/sidebar'
import { NotificationBell } from '@/components/notifications-bell'
import { ThemeToggle } from '@/components/theme-toggle'
import { LanguageSwitcher } from '@/components/language-switcher'
import { MobileBottomNav } from '@/components/mobile-bottom-nav'
import { AuthGuard } from '@/components/AuthGuard'

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard requiredRole="TEACHER">
      <div className="flex min-h-screen bg-background">
        <Sidebar role="TEACHER" />
        <div className="flex flex-col flex-1 min-w-0">
          <header
            className="sticky top-0 z-20 flex items-center justify-end gap-2 h-14 px-4 sm:px-6 lg:px-8"
            style={{
              background: 'var(--surface-header)',
              backdropFilter: 'blur(12px)',
              borderBottom: '1px solid var(--tint-06)',
            }}
          >
            <LanguageSwitcher />
            <ThemeToggle />
            <NotificationBell />
          </header>
          <main className="flex-1 overflow-auto">
            <div className="p-4 sm:p-6 lg:p-8 pb-20 lg:pb-8">{children}</div>
          </main>
        </div>
        <MobileBottomNav role="TEACHER" />
      </div>
    </AuthGuard>
  )
}
