'use client'
import { useEffect, useState, useRef } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useAuthStore } from '@/store/auth'
import {
  UserCheck, GraduationCap, BookOpen, AlertTriangle,
  Activity, Clock, AlertCircle, CheckCircle2, TrendingUp,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { statsApi, type DashboardStats } from '@/lib/people-api'
import { classesApi, type TodaySession } from '@/lib/classes-api'
import { attendanceApi, type UnmarkedClass } from '@/lib/attendance-api'
import { AttendanceStatsWidget } from '@/components/attendance-stats-widget'
import Link from 'next/link'

function useCountUp(target: number, duration = 1200) {
  const [count, setCount] = useState(0)
  const rafRef = useRef<number>(0)
  useEffect(() => {
    if (target === 0) { setCount(0); return }
    const start = performance.now()
    const tick = (now: number) => {
      const elapsed = now - start
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setCount(Math.round(eased * target))
      if (progress < 1) rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [target, duration])
  return count
}

function StatCard({ label, value, icon: Icon, color, bg, loading }: {
  label: string; value: number; icon: React.ElementType
  color: string; bg: string; loading: boolean
}) {
  const animated = useCountUp(loading ? 0 : value)
  return (
    <Card className="border-0 shadow-lg transition-all duration-200 hover:scale-[1.01] hover:shadow-xl"
      style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
      <CardContent className="p-5">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-16 mt-2" />
          </div>
        ) : (
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-fg-2 font-medium uppercase tracking-wider">{label}</p>
              <p className="text-3xl font-bold text-foreground mt-1 tabular-nums">{animated}</p>
            </div>
            <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: bg }}>
              <Icon className="w-5 h-5" style={{ color }} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function AdminDashboard() {
  const t = useTranslations('admin.dashboard')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const { user } = useAuthStore()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? t('greetingMorning') : hour < 17 ? t('greetingAfternoon') : t('greetingEvening')
  const dateLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn',
  }).format(new Date())

  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [todaySessions, setTodaySessions] = useState<TodaySession[]>([])
  const [todayLoading, setTodayLoading] = useState(true)
  const [unmarked, setUnmarked] = useState<UnmarkedClass[]>([])

  useEffect(() => {
    statsApi.get().then(setStats).catch(() => {}).finally(() => setStatsLoading(false))
    classesApi.today()
      .then(setTodaySessions)
      .catch(() => {})
      .finally(() => setTodayLoading(false))
    attendanceApi.unmarkedToday().then(setUnmarked).catch(() => {})
  }, [])

  const statDefs = [
    { label: t('statTeachers'), value: stats?.total_teachers ?? 0, icon: UserCheck, color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
    { label: t('statActiveStudents'), value: stats?.total_active_students ?? 0, icon: GraduationCap, color: '#6366f1', bg: 'rgba(99,102,241,0.12)' },
    {
      label: t('statExpiredPlans'), value: stats?.total_expired_students ?? 0,
      icon: AlertTriangle,
      color: (stats?.total_expired_students ?? 0) > 0 ? '#f59e0b' : 'var(--fg-3)',
      bg: (stats?.total_expired_students ?? 0) > 0 ? 'rgba(245,158,11,0.12)' : 'rgba(100,116,139,0.1)',
    },
    { label: t('statTotalPlans'), value: stats?.total_plans ?? 0, icon: BookOpen, color: '#06b6d4', bg: 'rgba(6,182,212,0.12)' },
  ]

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {greeting}, {user?.first_name ?? 'Admin'} 👋
          </h1>
          <p className="text-fg-2 mt-1 text-sm">
            {dateLabel}
          </p>
        </div>
        <Badge className="text-xs px-3 py-1 font-medium"
          style={{ background: 'rgba(99,102,241,0.2)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.3)' }}>
          {t('badge')}
        </Badge>
      </div>

      {/* Animated stat cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {statDefs.map(s => (
          <StatCard key={s.label} {...s} loading={statsLoading} />
        ))}
      </div>

      {/* Alerts row */}
      {unmarked.length > 0 && (
        <div className="rounded-xl p-4 flex items-start gap-3"
          style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}>
          <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-300">
              {t('unmarkedAlert')}
            </p>
            <p className="text-xs text-amber-400/70 mt-0.5">
              {unmarked.map(c => c.class_name).join(', ')}
            </p>
          </div>
          <Link href="/admin/attendance">
            <Button size="sm" className="text-xs h-7"
              style={{ background: 'rgba(245,158,11,0.2)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.3)' }}>
              {t('markNow')}
            </Button>
          </Link>
        </div>
      )}

      {(stats?.total_expired_students ?? 0) > 0 && (
        <div className="rounded-xl p-4 flex items-start gap-3"
          style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-red-300">
              {t('expiredPlansAlert')}
            </p>
          </div>
          <Link href="/admin/students">
            <Button size="sm" className="text-xs h-7"
              style={{ background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)' }}>
              {tCommon('view')}
            </Button>
          </Link>
        </div>
      )}

      {/* Attendance stats */}
      <AttendanceStatsWidget />

      {/* Today's classes */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold text-foreground">
              {t('todaysClasses')}
              {!todayLoading && (
                <span className="ms-2 text-xs font-normal px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(99,102,241,0.2)', color: '#a5b4fc' }}>
                  {t('sessionsCountBadge', { count: todaySessions.length })}
                </span>
              )}
            </CardTitle>
            <Clock className="w-4 h-4 text-fg-3" />
          </div>
        </CardHeader>
        <CardContent className="space-y-0">
          {todayLoading ? (
            <div className="space-y-3 py-1">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-5 w-16" />
                </div>
              ))}
            </div>
          ) : todaySessions.length === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-fg-4" />
              <p className="text-sm text-fg-3">{t('noClassesToday')}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[400px]">
                <tbody>
                  {todaySessions.map((s) => (
                    <tr key={s.id} className="border-b last:border-b-0 hover:bg-foreground/[0.02] transition-colors"
                      style={{ borderColor: 'var(--tint-05)' }}>
                      <td className="py-3 pe-4 w-16">
                        <span className="text-xs font-mono font-semibold" style={{ color: s.class_color }}>
                          {s.start_time.slice(0, 5)}
                        </span>
                      </td>
                      <td className="py-3 pe-4">
                        <p className="font-medium text-foreground truncate">{s.class_name}</p>
                        <p className="text-xs text-fg-3">{s.teacher_name ?? t('noTeacher')}</p>
                      </td>
                      <td className="py-3 pe-4 hidden sm:table-cell">
                        <span className="text-xs text-fg-2">{t('studentsCountBadge', { count: s.student_count })}</span>
                      </td>
                      <td className="py-3 text-end">
                        {s.is_cancelled ? (
                          <Badge className="text-xs" style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.25)' }}>
                            {tCommon('cancelled')}
                          </Badge>
                        ) : (
                          <Badge className="text-xs" style={{ background: 'rgba(16,185,129,0.12)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }}>
                            {tCommon('scheduled')}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Weekly trend placeholder */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold text-foreground">{t('quickActions')}</CardTitle>
            <TrendingUp className="w-4 h-4 text-fg-3" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { href: '/admin/students', label: t('qaAddStudent'), color: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
              { href: '/admin/teachers', label: t('qaAddTeacher'), color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
              { href: '/admin/classes', label: t('qaAddClass'), color: '#06b6d4', bg: 'rgba(6,182,212,0.1)' },
              { href: '/admin/attendance', label: t('qaViewTimetable'), color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
            ].map(a => (
              <Link key={a.href} href={a.href}
                className="flex flex-col items-center gap-2 p-4 rounded-xl text-center transition-all hover:scale-[1.02]"
                style={{ background: a.bg, border: `1px solid ${a.color}20` }}>
                <Activity className="w-5 h-5" style={{ color: a.color }} />
                <span className="text-xs font-medium" style={{ color: a.color }}>{a.label}</span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
