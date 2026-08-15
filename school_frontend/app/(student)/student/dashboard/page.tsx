'use client'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useAuthStore } from '@/store/auth'
import { CalendarDays, ClipboardCheck, CreditCard, Bell, CheckCircle2, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { studentsApi, type Student } from '@/lib/people-api'
import { classesApi, type TodaySession } from '@/lib/classes-api'
import { attendanceApi, type AttendanceRecord } from '@/lib/attendance-api'
import { notificationsApi } from '@/lib/notifications-api'
import Link from 'next/link'

function AttendanceRing({ rate, size = 80 }: { rate: number; size?: number }) {
  const r = (size - 12) / 2
  const circ = 2 * Math.PI * r
  const fill = (rate / 100) * circ
  const color = rate >= 80 ? '#10b981' : rate >= 60 ? '#f59e0b' : '#ef4444'
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tint-06)" strokeWidth="10" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="10"
        strokeDasharray={`${fill} ${circ}`} strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 1s ease' }} />
    </svg>
  )
}

function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(pct, 100))
  const color = clamped <= 15 ? '#ef4444' : clamped <= 40 ? '#f59e0b' : '#10b981'
  return (
    <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--tint-08)' }}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${clamped}%`, background: color }} />
    </div>
  )
}

export default function StudentDashboard() {
  const t = useTranslations('student.dashboard')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const { user } = useAuthStore()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? t('greetingMorning') : hour < 17 ? t('greetingAfternoon') : t('greetingEvening')

  const [profile, setProfile] = useState<Student | null>(null)
  const [schedule, setSchedule] = useState<TodaySession[]>([])
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.allSettled([
      studentsApi.myProfile().then(setProfile),
      classesApi.mySchedule().then(setSchedule),
      attendanceApi.myAttendance().then(setAttendance),
      notificationsApi.unreadCount().then(setUnreadCount),
    ]).finally(() => setLoading(false))
  }, [])

  const totalAttendance = attendance.length
  const presentCount = attendance.filter(a => a.status === 'PRESENT').length
  const attendanceRate = totalAttendance > 0 ? Math.round((presentCount / totalAttendance) * 100) : 0

  const activePlans = (profile?.plans ?? []).filter(p => p.status === 'ACTIVE')

  const now = new Date()
  const todayJs = now.getDay()
  const todayDjango = (todayJs + 6) % 7

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{greeting}, {user?.first_name ?? t('badge')} 👋</h1>
          <p className="text-fg-2 mt-1 text-sm">
            {new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn' }).format(now)}
          </p>
        </div>
        <Badge className="text-xs px-3 py-1 font-medium"
          style={{ background: 'rgba(6,182,212,0.2)', color: '#67e8f9', border: '1px solid rgba(6,182,212,0.3)' }}>
          {t('badge')}
        </Badge>
      </div>

      {/* 4 stat cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
            <CardContent className="p-5 space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-12" /></CardContent>
          </Card>
        )) : [
          { label: t('statClassesToday'), value: schedule.filter(s => !s.is_cancelled).length.toString(), icon: CalendarDays, color: '#6366f1', bg: 'rgba(99,102,241,0.12)' },
          { label: t('statAttendance'), value: totalAttendance > 0 ? `${attendanceRate}%` : tCommon('dash'), icon: ClipboardCheck, color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
          { label: t('statUnreadAlerts'), value: unreadCount.toString(), icon: Bell, color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
          {
            label: t('statPlanStatus'),
            value: activePlans.length === 0 ? t('noPlan') : `${activePlans.length} ${tCommon('active')}`,
            icon: CreditCard,
            color: activePlans.length > 0 ? '#10b981' : '#ef4444',
            bg: activePlans.length > 0 ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
          },
        ].map(s => {
          const Icon = s.icon
          return (
            <Card key={s.label} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-fg-2 font-medium uppercase tracking-wider">{s.label}</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{s.value}</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: s.bg }}>
                    <Icon className="w-5 h-5" style={{ color: s.color }} />
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Today's schedule */}
        <div className="xl:col-span-2">
          <Card className="border-0 h-full" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold text-foreground">{t('todaysClasses')}</CardTitle>
                <CalendarDays className="w-4 h-4 text-fg-3" />
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>
              ) : schedule.length === 0 ? (
                <div className="py-8 text-center">
                  <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-fg-4" />
                  <p className="text-sm text-fg-3">{t('noClassesToday')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {schedule.map(s => (
                    <div key={s.id}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg"
                      style={{
                        background: s.is_cancelled ? 'rgba(239,68,68,0.06)' : `${s.class_color}12`,
                        border: `1px solid ${s.is_cancelled ? 'rgba(239,68,68,0.15)' : `${s.class_color}30`}`,
                      }}>
                      <div className="w-1.5 h-8 rounded-full flex-shrink-0" style={{ background: s.is_cancelled ? '#ef4444' : s.class_color }} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium truncate ${s.is_cancelled ? 'text-fg-3 line-through' : 'text-foreground'}`}>
                          {s.class_name}
                        </p>
                        <p className="text-xs text-fg-3">{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}{s.room ? ` · ${s.room}` : ''}</p>
                      </div>
                      {s.is_cancelled && (
                        <Badge className="text-[10px] flex-shrink-0" style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.2)' }}>
                          {t('cancelledBadge')}
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side column: attendance ring + plan */}
        <div className="space-y-4">
          {/* Attendance ring */}
          <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-foreground">{t('attendanceRate')}</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex flex-col items-center gap-3">
                  <Skeleton className="w-20 h-20 rounded-full" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="relative">
                    <AttendanceRing rate={attendanceRate} size={88} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-lg font-bold text-foreground">{attendanceRate}%</span>
                    </div>
                  </div>
                  <p className="text-xs text-fg-2">{t('presentSummary', { present: presentCount, total: totalAttendance })}</p>
                  <div className="text-xs font-medium"
                    style={{ color: attendanceRate >= 80 ? '#10b981' : attendanceRate >= 60 ? '#f59e0b' : '#ef4444' }}>
                    {attendanceRate >= 80 ? t('statusExcellent') : attendanceRate >= 60 ? t('statusNeedsImprovement') : t('statusPoor')}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Plan cards — active plans only */}
          <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t('myPlans')}</CardTitle>
                <Link href="/student/plans" className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
                  {t('viewAllPlans')}
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-3 w-24" /></div>
              ) : activePlans.length === 0 ? (
                <div className="text-center py-3">
                  <AlertTriangle className="w-6 h-6 mx-auto mb-1 text-red-400" />
                  <p className="text-xs text-fg-2">{t('noPlanShort')}</p>
                  <p className="text-xs text-fg-3 mt-1">{t('contactAdmin')}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {activePlans.map(plan => {
                    const remaining = plan.remaining_sessions ?? 0
                    const total    = plan.total_sessions ?? remaining
                    const pct      = total > 0 ? (remaining / total) * 100 : 0
                    const isDebt   = remaining < 0
                    const isExpired = !isDebt && (plan.status === 'EXPIRED' || remaining === 0)
                    const isLow    = !isExpired && !isDebt && remaining <= 3

                    return (
                      <div key={plan.id} className="pb-3 last:pb-0" style={{ borderBottom: '1px solid var(--tint-06)' }}>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          {isDebt || isExpired ? <span>🔴</span> : isLow ? <span>⚠️</span> : null}
                          <p className="text-sm font-medium text-foreground truncate">📚 {plan.class_name}</p>
                        </div>
                        {isDebt ? (
                          <>
                            <p className="text-xs text-red-400 font-medium">{t('debtBadge', { count: -remaining })}</p>
                            <p className="text-xs text-red-400 mt-1.5">{t('contactAdmin')}</p>
                          </>
                        ) : isExpired ? (
                          <>
                            <p className="text-xs text-red-400 font-medium">{t('planExpiredBadge')}</p>
                            <p className="text-xs text-fg-3 mt-0.5">{t('zeroSessionsLeft')}</p>
                            <p className="text-xs text-red-400 mt-1.5">{t('contactAdmin')}</p>
                          </>
                        ) : isLow ? (
                          <>
                            <p className="text-xs text-amber-400 font-medium mb-1.5">
                              {t('activeLowSessions', { count: remaining })}
                            </p>
                            <ProgressBar pct={pct} />
                            <p className="text-xs text-red-400 mt-1.5">{t('contactAdmin')}</p>
                          </>
                        ) : (
                          <>
                            <div className="flex items-center justify-between mb-1.5 text-xs">
                              <span className="text-emerald-400 font-medium">{t('activeBadge')}</span>
                              <span className="text-foreground font-medium">
                                {t('sessionsRemaining', { count: remaining })}
                              </span>
                            </div>
                            <ProgressBar pct={pct} />
                            <p className="text-xs text-fg-3 mt-1.5">{t('ofTotalSessions', { count: total })}</p>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Recent notifications link */}
      {unreadCount > 0 && (
        <Link href="/student/notifications">
          <div className="rounded-xl px-4 py-3 flex items-center gap-3 cursor-pointer transition-all hover:opacity-90"
            style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}>
            <Bell className="w-4 h-4 text-indigo-400 flex-shrink-0" />
            <p className="text-sm text-indigo-300">{t('unreadNotifications', { count: unreadCount })}</p>
          </div>
        </Link>
      )}
    </div>
  )
}
