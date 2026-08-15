'use client'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useAuthStore } from '@/store/auth'
import { BookOpen, Users, ClipboardCheck, Calendar, CheckCircle2, ArrowRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { classesApi, fmtTime, type ClassItem } from '@/lib/classes-api'
import { attendanceApi } from '@/lib/attendance-api'
import { AttendanceStatsWidget } from '@/components/attendance-stats-widget'
import Link from 'next/link'

function todayDjangoDay() {
  return (new Date().getDay() + 6) % 7
}

// Django day_of_week: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

export default function TeacherDashboard() {
  const t = useTranslations('teacher.dashboard')
  const tDays = useTranslations('admin.timetable.days')
  const locale = useLocale()
  const { user } = useAuthStore()
  const now = new Date()
  const hour = now.getHours()
  const greeting = hour < 12 ? t('greetingMorning') : hour < 17 ? t('greetingAfternoon') : t('greetingEvening')

  const [classes, setClasses] = useState<ClassItem[]>([])
  const [unmarked, setUnmarked] = useState<number>(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.allSettled([
      classesApi.myClasses().then(setClasses),
      attendanceApi.unmarkedToday().then(u => setUnmarked(u.length)),
    ]).finally(() => setLoading(false))
  }, [])

  const today = todayDjangoDay()
  const todayClasses = classes.filter(cls => cls.schedules.some(s => s.day_of_week === today))
  const totalStudents = classes.reduce((sum, c) => sum + c.student_count, 0)
  const sessionsPerWeek = classes.reduce((sum, c) => sum + c.schedules.length, 0)

  const statCards = [
    { label: t('statMyClasses'), value: loading ? '—' : classes.length.toString(), icon: BookOpen, color: '#6366f1', bg: 'rgba(99,102,241,0.12)' },
    { label: t('statTotalStudents'), value: loading ? '—' : totalStudents.toString(), icon: Users, color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
    { label: t('statSessionsWeek'), value: loading ? '—' : sessionsPerWeek.toString(), icon: Calendar, color: '#06b6d4', bg: 'rgba(6,182,212,0.12)' },
    { label: t('statClassesToday'), value: loading ? '—' : todayClasses.length.toString(), icon: ClipboardCheck, color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
  ]

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{greeting}, {user?.first_name ?? t('badge')} 👋</h1>
          <p className="text-fg-2 mt-1 text-sm">
            {new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn' }).format(now)}
          </p>
        </div>
        <Badge className="text-xs px-3 py-1 font-medium"
          style={{ background: 'rgba(16,185,129,0.2)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.3)' }}>
          {t('badge')}
        </Badge>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map(s => {
          const Icon = s.icon
          return (
            <Card key={s.label} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
              <CardContent className="p-5">
                {loading ? (
                  <div className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-10 mt-2" /></div>
                ) : (
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs text-fg-2 font-medium uppercase tracking-wider">{s.label}</p>
                      <p className="text-2xl font-bold text-foreground mt-1">{s.value}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: s.bg }}>
                      <Icon className="w-5 h-5" style={{ color: s.color }} />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Today's classes with Mark Attendance CTA */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold text-foreground">
              {tDays(DAY_KEYS[today])} — {t('todaysClasses')}
              {!loading && (
                <span className="ms-2 text-xs font-normal px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(16,185,129,0.15)', color: '#6ee7b7' }}>
                  {t('scheduledCount', { count: todayClasses.length })}
                </span>
              )}
            </CardTitle>
            {unmarked > 0 && (
              <Badge className="text-xs animate-pulse"
                style={{ background: 'rgba(245,158,11,0.15)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.25)' }}>
                {t('unmarkedCount', { count: unmarked })}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
          ) : todayClasses.length === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-fg-4" />
              <p className="text-sm text-fg-3">{t('noClassesToday')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {todayClasses.map(cls => {
                const todaySlots = cls.schedules.filter(s => s.day_of_week === today)
                return (
                  <div key={cls.id} className="flex items-center gap-4 px-4 py-3 rounded-xl"
                    style={{ background: `${cls.color}10`, border: `1px solid ${cls.color}25` }}>
                    <div className="w-2 h-10 rounded-full flex-shrink-0" style={{ background: cls.color }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{cls.name}</p>
                      <div className="flex items-center gap-3 mt-0.5 text-xs text-fg-2">
                        <span>{t('studentsCount', { count: cls.student_count })}</span>
                        {todaySlots.map(slot => (
                          <span key={slot.id}>{fmtTime(slot.start_time)} – {fmtTime(slot.end_time)}{slot.room ? ` · ${slot.room}` : ''}</span>
                        ))}
                      </div>
                    </div>
                    <Link href={`/teacher/attendance?class_id=${cls.id}`}>
                      <Button size="sm" className="gap-1 text-xs h-8 flex-shrink-0"
                        style={{ background: `${cls.color}20`, color: cls.color, border: `1px solid ${cls.color}30` }}>
                        {t('mark')} <ArrowRight className="w-3 h-3" />
                      </Button>
                    </Link>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Attendance stats */}
      <AttendanceStatsWidget />

      {/* All classes summary */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold text-foreground">{t('allClasses')}</CardTitle>
            <Link href="/teacher/classes">
              <span className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">{t('viewDetails')}</span>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-0">
          {loading ? (
            <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : classes.length === 0 ? (
            <p className="text-sm text-fg-3 py-4 text-center">{t('noClassesAssigned')}</p>
          ) : (
            classes.map(cls => (
              <div key={cls.id} className="flex items-center gap-4 py-3 border-b last:border-b-0"
                style={{ borderColor: 'var(--tint-05)' }}>
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: cls.color }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{cls.name}</p>
                  <p className="text-xs text-fg-3">{cls.level_display}</p>
                </div>
                <div className="text-end flex-shrink-0">
                  <p className="text-xs text-fg-1">{t('studentsCount', { count: cls.student_count })}</p>
                  <p className="text-xs text-fg-3">{t('sessionsPerWeek', { count: cls.schedules.length })}</p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
