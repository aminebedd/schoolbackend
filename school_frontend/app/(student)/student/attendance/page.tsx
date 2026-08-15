'use client'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { ClipboardList, Calendar, TrendingUp, ChevronLeft, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { attendanceApi, STATUS_CONFIG, type AttendanceRecord } from '@/lib/attendance-api'
import { studentsApi, type StudentPlan } from '@/lib/people-api'

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string, locale: string) {
  const [y, m] = key.split('-')
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', { month: 'long', year: 'numeric', numberingSystem: 'latn' })
    .format(new Date(parseInt(y), parseInt(m) - 1, 1))
}

export default function StudentAttendancePage() {
  const t = useTranslations('student.attendance')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [plans, setPlans] = useState<StudentPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(() => monthKey(new Date()))

  useEffect(() => {
    setLoading(true)
    attendanceApi.myAttendance(month)
      .then(setRecords)
      .catch(() => toast.error(tCommon('loadFailed')))
      .finally(() => setLoading(false))
  }, [month])

  useEffect(() => {
    studentsApi.myProfile().then(p => setPlans(p.plans)).catch(() => {})
  }, [])

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(y, m - 1 + delta, 1)
    setMonth(monthKey(d))
  }
  const isCurrentMonth = month === monthKey(new Date())

  const present = records.filter(r => r.status === 'PRESENT').length
  const absent  = records.filter(r => r.status === 'ABSENT').length
  const late    = records.filter(r => r.status === 'LATE').length
  const total   = records.length
  const absenceRate = total > 0 ? Math.round(absent / total * 100) : 0
  const attendanceRate = total > 0 ? Math.round(present / total * 100) : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={ClipboardList}
      />

      {/* Month navigator */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" className="w-8 h-8 text-fg-2 hover:text-foreground"
          onClick={() => shiftMonth(-1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <h2 className="text-base font-semibold text-foreground">{monthLabel(month, locale)}</h2>
        <Button variant="ghost" size="icon" className="w-8 h-8 text-fg-2 hover:text-foreground"
          disabled={isCurrentMonth}
          onClick={() => shiftMonth(1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      {/* Monthly summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: t('statPresent'), count: present, color: '#10b981', bg: 'rgba(16,185,129,0.12)'  },
          { label: t('statAbsent'),  count: absent,  color: '#ef4444', bg: 'rgba(239,68,68,0.12)'   },
          { label: t('statLate'),    count: late,    color: '#f59e0b', bg: 'rgba(245,158,11,0.12)'  },
          { label: t('statAttendance'), count: null, color: attendanceRate >= 80 ? '#10b981' : attendanceRate >= 60 ? '#f59e0b' : '#ef4444',
            bg: 'var(--tint-04)', value: `${attendanceRate}%` },
        ].map(({ label, count, color, bg, value }) => (
          <div key={label} className="rounded-xl p-4 text-center"
            style={{ background: bg, border: `1px solid ${color}25` }}>
            <p className="text-2xl font-bold" style={{ color }}>
              {value ?? count}
            </p>
            <p className="text-xs text-fg-2 mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Absence alert */}
      {absenceRate >= 20 && total > 0 && (
        <div className="flex items-center gap-3 rounded-xl px-4 py-3"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
          <TrendingUp className="w-4 h-4 text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-300">
            {t('absenceRateAlert', { rate: absenceRate })}
            {absenceRate >= 30 ? t('contactTeacherSuggestion') : t('improveSuggestion')}
          </p>
        </div>
      )}

      {/* Per-class summary */}
      {plans.length > 0 && (
        <div className="rounded-xl p-4" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-06)' }}>
          <h3 className="text-sm font-semibold text-foreground mb-3">{t('summaryBySubject')}</h3>
          <div className="space-y-2">
            {plans.map(plan => {
              const presences = records.filter(r => r.class_ref === plan.class_id && r.status === 'PRESENT').length
              return (
                <div key={plan.id} className="flex items-center justify-between text-sm">
                  <span className="text-fg-1">{plan.class_name}</span>
                  <span className="text-fg-2 text-xs">
                    {t('sessionsRemaining', { count: plan.remaining_sessions })} · {t('presencesCount', { count: presences })}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Attendance timeline */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)' }} />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="text-center py-16">
          <Calendar className="w-10 h-10 mx-auto mb-3 text-fg-4" />
          <p className="text-fg-2">{t('noRecords', { month: monthLabel(month, locale) })}</p>
        </div>
      ) : (
        <div className="space-y-1">
          {records.map(record => {
            const cfg = STATUS_CONFIG[record.status]
            const dateObj = new Date(record.date + 'T00:00:00')
            return (
              <div key={record.id}
                className="flex items-center gap-4 px-4 py-3 rounded-xl"
                style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-06)' }}>
                {/* Status dot */}
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: cfg.color }} />

                {/* Date */}
                <div className="w-24 flex-shrink-0">
                  <p className="text-xs font-semibold text-foreground">
                    <span dir="ltr">{dateObj.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</span>
                  </p>
                  <p className="text-xs text-fg-3">
                    <span dir="ltr">{dateObj.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</span>
                  </p>
                </div>

                {/* Class */}
                <div className="flex-1 min-w-0 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: record.class_color }} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{record.class_name}</p>
                    <p className="text-xs text-fg-3 truncate">{record.level_display}</p>
                  </div>
                </div>

                {/* Status badge */}
                <Badge className="flex-shrink-0 text-xs px-2.5 py-0.5"
                  style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}35` }}>
                  {record.status === 'PRESENT' ? t('statPresent') : record.status === 'ABSENT' ? t('statAbsent') : t('statLate')}
                </Badge>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
