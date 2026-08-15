'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  LayoutDashboard, GraduationCap, School, Bell,
  BookOpen, ClipboardList, CalendarDays, UserCheck,
} from 'lucide-react'
import type { UserRole } from '@/store/auth'

interface NavItem {
  href: string
  labelKey: string
  icon: React.ElementType
}

const BOTTOM_NAV: Record<UserRole, NavItem[]> = {
  ADMIN: [
    { href: '/admin/dashboard', labelKey: 'home', icon: LayoutDashboard },
    { href: '/admin/students', labelKey: 'students', icon: GraduationCap },
    { href: '/admin/classes', labelKey: 'classes', icon: School },
    { href: '/admin/notifications', labelKey: 'alerts', icon: Bell },
  ],
  TEACHER: [
    { href: '/teacher/dashboard', labelKey: 'home', icon: LayoutDashboard },
    { href: '/teacher/classes', labelKey: 'classes', icon: BookOpen },
    { href: '/teacher/attendance', labelKey: 'attendance', icon: ClipboardList },
    { href: '/teacher/notifications', labelKey: 'alerts', icon: Bell },
  ],
  STUDENT: [
    { href: '/student/dashboard', labelKey: 'home', icon: LayoutDashboard },
    { href: '/student/schedule', labelKey: 'schedule', icon: CalendarDays },
    { href: '/student/attendance', labelKey: 'attendance', icon: ClipboardList },
    { href: '/student/notifications', labelKey: 'alerts', icon: Bell },
  ],
}

export function MobileBottomNav({ role }: { role: UserRole }) {
  const pathname = usePathname()
  const t = useTranslations('nav')
  const items = BOTTOM_NAV[role] ?? []

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-center justify-around px-2 pb-safe"
      style={{
        background: 'rgba(10,15,30,0.97)',
        backdropFilter: 'blur(16px)',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        height: '60px',
      }}
    >
      {items.map(item => {
        const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            href={item.href}
            className="flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition-all"
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center transition-all"
              style={isActive ? { background: 'rgba(99,102,241,0.25)' } : {}}
            >
              <Icon
                className="w-4.5 h-4.5"
                style={{ color: isActive ? '#818cf8' : '#64748b', width: '18px', height: '18px' }}
              />
            </div>
            <span className="text-[10px] font-medium" style={{ color: isActive ? '#818cf8' : '#64748b' }}>
              {t(item.labelKey)}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
