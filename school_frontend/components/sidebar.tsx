'use client'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  LayoutDashboard, Users, GraduationCap, BookOpen, CalendarDays,
  ClipboardList, Bell, Menu, X, LogOut, ChevronRight, BookMarked,
  School, UserCheck, Clock, CalendarRange, Settings, LineChart
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { useAuthStore, type UserRole } from '@/store/auth'
import toast from 'react-hot-toast'

interface NavItem {
  href: string
  labelKey: string
  icon: React.ElementType
}

const NAV_ITEMS: Record<UserRole, NavItem[]> = {
  ADMIN: [
    { href: '/admin/dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
    { href: '/admin/teachers', labelKey: 'teachers', icon: UserCheck },
    { href: '/admin/students', labelKey: 'students', icon: GraduationCap },
    { href: '/admin/classes', labelKey: 'classes', icon: School },
    { href: '/admin/attendance', labelKey: 'attendance', icon: ClipboardList },
    { href: '/admin/today', labelKey: 'today', icon: Clock },
    { href: '/admin/timetable', labelKey: 'timetable', icon: CalendarRange },
    { href: '/admin/notifications', labelKey: 'notifications', icon: Bell },
    { href: '/admin/settings', labelKey: 'settings', icon: Settings },
  ],
  TEACHER: [
    { href: '/teacher/dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
    { href: '/teacher/classes', labelKey: 'myClasses', icon: BookOpen },
    { href: '/teacher/attendance', labelKey: 'attendance', icon: ClipboardList },
    { href: '/teacher/notifications', labelKey: 'notifications', icon: Bell },
  ],
  STUDENT: [
    { href: '/student/dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
    { href: '/student/schedule', labelKey: 'schedule', icon: CalendarDays },
    { href: '/student/attendance', labelKey: 'attendance', icon: ClipboardList },
    { href: '/student/plans', labelKey: 'myPlans', icon: BookMarked },
    { href: '/student/notifications', labelKey: 'notifications', icon: Bell },
  ],
}

interface SidebarProps {
  role: UserRole
}

export function Sidebar({ role }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, logout } = useAuthStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const t = useTranslations('nav')
  const tCommon = useTranslations('common')

  const navItems = [...(NAV_ITEMS[role] ?? [])]
  if (role === 'ADMIN' && user?.is_super_admin) {
    navItems.splice(navItems.length - 1, 0, { href: '/admin/finance', labelKey: 'finance', icon: LineChart })
  }

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      const { accessToken, refreshToken } = useAuthStore.getState()
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
      if (refreshToken) {
        await fetch(`${apiUrl}/api/auth/logout/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({ refresh: refreshToken }),
        }).catch(() => {})
      }
      logout()
      toast.success(t('logoutSuccess'))
      router.push('/login')
    } catch {
      toast.error(t('logoutFailed'))
    } finally {
      setIsLoggingOut(false)
    }
  }

  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase() || user.email[0].toUpperCase()
    : '?'

  const roleBadgeColor: Record<UserRole, string> = {
    ADMIN: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    TEACHER: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    STUDENT: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  }

  const roleLabel: Record<UserRole, string> = {
    ADMIN: t('administrator'),
    TEACHER: t('teacher'),
    STUDENT: t('student'),
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-4 py-5 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
          <BookMarked className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="font-bold text-white text-sm">{tCommon('appName')}</span>
          <p className="text-xs" style={{ color: '#64748b' }}>{tCommon('appTagline')}</p>
        </div>
      </div>

      <Separator style={{ background: 'rgba(255,255,255,0.06)' }} />

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              style={isActive ? { background: 'linear-gradient(135deg, rgba(99,102,241,0.25), rgba(99,102,241,0.1))', borderInlineStart: '2px solid #6366f1' } : {}}
            >
              <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
              <span className="flex-1">{t(item.labelKey)}</span>
              {isActive && <ChevronRight className="w-3 h-3 text-indigo-400 flex-shrink-0 rtl:rotate-180" />}
            </Link>
          )
        })}
      </nav>

      <Separator style={{ background: 'rgba(255,255,255,0.06)' }} />

      {/* User profile + logout */}
      <div className="p-3">
        <div className="flex items-center gap-3 px-3 py-3 rounded-xl"
          style={{ background: 'rgba(255,255,255,0.04)' }}>
          <Avatar className="w-9 h-9 flex-shrink-0">
            <AvatarFallback className="text-sm font-semibold text-white"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{user?.full_name ?? user?.email}</p>
            <span className={`inline-block text-xs px-2 py-0.5 rounded-full border ${roleBadgeColor[role]}`}>
              {roleLabel[role]}
            </span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-8 h-8 text-slate-400 hover:text-red-400 hover:bg-red-500/10 flex-shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 flex-shrink-0 h-screen sticky top-0"
        style={{ background: '#0a0f1e', borderInlineEnd: '1px solid rgba(255,255,255,0.06)' }}>
        <SidebarContent />
      </aside>

      {/* Mobile hamburger */}
      <div className="lg:hidden fixed top-4 start-4 z-50">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="w-10 h-10 rounded-lg text-white"
          style={{ background: 'rgba(15,23,42,0.9)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.1)' }}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </Button>
      </div>

      {/* Mobile sidebar overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 flex flex-col h-full z-50"
            style={{ background: '#0a0f1e', borderInlineEnd: '1px solid rgba(255,255,255,0.06)' }}>
            <SidebarContent />
          </aside>
        </div>
      )}
    </>
  )
}
