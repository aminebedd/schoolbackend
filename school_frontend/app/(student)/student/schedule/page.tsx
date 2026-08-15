'use client'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Calendar, Clock, MapPin, User, Ban } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import {
  classesApi, fmtTime, ALG_DAYS, type TodaySession,
} from '@/lib/classes-api'

// Django day_of_week: 0=Monday … 6=Sunday — maps directly onto admin.timetable.days.* keys
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

// Hours 08:00–19:00 (12 rows)
const HOURS = Array.from({ length: 12 }, (_, i) => i + 8)

function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

// JS getDay(): 0=Sun, 1=Mon…6=Sat
// Django day_of_week: 0=Mon, 1=Tue…6=Sun
// To convert: (jsDay + 6) % 7
function jsToAlgDjango(jsDay: number): number {
  return (jsDay + 6) % 7
}

export default function StudentSchedulePage() {
  const t = useTranslations('student.schedule')
  const tDays = useTranslations('admin.timetable.days')
  const locale = useLocale()
  const [schedule, setSchedule] = useState<TodaySession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const today = new Date()
  const todayDjango = jsToAlgDjango(today.getDay())

  useEffect(() => {
    classesApi.mySchedule()
      .then(data => { setSchedule(data); setError(false) })
      .catch(() => { toast.error(t('loadErrorDescription')); setError(true) })
      .finally(() => setLoading(false))
  }, [])

  const byDay: Record<number, TodaySession[]> = {}
  schedule.forEach(s => { (byDay[s.day_of_week] ??= []).push(s) })

  // Only show Algerian days that have sessions
  const activeDays = ALG_DAYS.filter(d => byDay[d]?.length)

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded animate-pulse" style={{ background: 'var(--tint-06)' }} />
        <div className="h-96 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)' }} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('title')} description={t('loadErrorTitle')} icon={Calendar} />
        <div className="text-center py-16 text-red-400 text-sm">
          {t('loadErrorDescription')}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn' }).format(today)}
        icon={Calendar}
      />

      {schedule.length === 0 ? (
        <div className="text-center py-20">
          <Calendar className="w-12 h-12 mx-auto mb-3 text-fg-4" />
          <p className="text-fg-2 text-lg font-medium">{t('noClassesTitle')}</p>
          <p className="text-fg-4 text-sm mt-1">{t('noClassesDescription')}</p>
        </div>
      ) : (
        <>
          {/* ── Desktop: Grid Calendar ─────────────────────────────────────── */}
          <div className="hidden lg:block rounded-xl overflow-hidden"
            style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>

            {/* Day headers — Algerian week only */}
            <div className="grid gap-px"
              style={{ gridTemplateColumns: `48px repeat(5, 1fr)`, background: 'var(--tint-05)' }}>
              <div className="bg-background/80 px-2 py-3" />
              {ALG_DAYS.map((day) => {
                const isToday = day === todayDjango
                return (
                  <div key={day}
                    className="px-3 py-3 text-center"
                    style={{
                      background: isToday ? 'rgba(99,102,241,0.15)' : 'var(--surface-header)',
                      borderBottom: isToday ? '2px solid #6366f1' : '2px solid transparent',
                    }}>
                    <p className={`text-xs font-semibold uppercase tracking-wider ${isToday ? 'text-indigo-400' : 'text-fg-3'}`}>
                      {tDays(DAY_KEYS[day]).slice(0, 3)}
                    </p>
                    {isToday && (
                      <span className="inline-block mt-0.5 text-[10px] text-indigo-300">{t('today')}</span>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Time rows */}
            {HOURS.map(hour => (
              <div key={hour} className="grid gap-px"
                style={{ gridTemplateColumns: `48px repeat(5, 1fr)`, minHeight: '56px', background: 'var(--tint-03)' }}>
                <div className="flex items-start justify-center pt-2 text-xs text-fg-4 font-mono"
                  style={{ background: 'var(--surface-cell-2)' }}>
                  {String(hour).padStart(2, '0')}:00
                </div>

                {ALG_DAYS.map(day => {
                  const isToday = day === todayDjango
                  const sessions = (byDay[day] ?? []).filter(s => {
                    const st = timeToMinutes(s.start_time)
                    const et = timeToMinutes(s.end_time)
                    return st < (hour + 1) * 60 && et > hour * 60
                  })
                  return (
                    <div key={day} className="relative p-0.5 min-h-[56px]"
                      style={{ background: isToday ? 'rgba(99,102,241,0.04)' : 'var(--surface-cell-0)' }}>
                      {sessions.map(s => {
                        const startMin = timeToMinutes(s.start_time)
                        if (Math.floor(startMin / 60) !== hour) return null
                        const durationHours = (timeToMinutes(s.end_time) - startMin) / 60
                        return (
                          <div key={s.id}
                            className="rounded-lg p-2 overflow-hidden"
                            style={{
                              background: s.is_cancelled ? 'rgba(239,68,68,0.08)' : `${s.class_color}20`,
                              border: s.is_cancelled
                                ? '1px solid rgba(239,68,68,0.3)'
                                : `1px solid ${s.class_color}40`,
                              minHeight: `${Math.max(durationHours * 56 - 4, 48)}px`,
                              opacity: s.is_cancelled ? 0.75 : 1,
                            }}>
                            <div className="flex items-start justify-between gap-1">
                              <p className="text-xs font-semibold truncate flex-1"
                                style={{ color: s.is_cancelled ? '#f87171' : s.class_color }}>
                                {s.class_name}
                              </p>
                              {s.is_cancelled && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-medium px-1 py-0.5 rounded flex-shrink-0"
                                  style={{ background: 'rgba(239,68,68,0.2)', color: '#f87171' }}>
                                  <Ban className="w-2 h-2" /> {t('cancelled')}
                                </span>
                              )}
                            </div>
                            {s.plan_expired && (
                              <p className="text-[9px] font-medium mt-0.5" style={{ color: '#f87171' }}>
                                {t('planExpiredWarning')}
                              </p>
                            )}
                            <p className="text-[10px] text-fg-2 mt-0.5 font-mono">
                              {fmtTime(s.start_time)}–{fmtTime(s.end_time)}
                            </p>
                            {s.room && (
                              <p className="text-[10px] text-fg-3 flex items-center gap-0.5 mt-0.5">
                                <MapPin className="w-2.5 h-2.5" />{s.room}
                              </p>
                            )}
                            {s.remaining_sessions != null && (
                              <p className="text-[10px] mt-0.5"
                                style={{ color: s.remaining_sessions <= 3 ? '#fbbf24' : 'var(--fg-3)' }}>
                                {t('sessionsRemaining', { count: s.remaining_sessions })}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>

          {/* ── Mobile: Day list ──────────────────────────────────────────── */}
          <div className="lg:hidden space-y-4">
            {activeDays.length === 0 ? (
              <p className="text-fg-3 text-sm">{t('noSessionsThisWeek')}</p>
            ) : activeDays.map(day => {
              const isToday = day === todayDjango
              return (
                <div key={day} className="rounded-xl overflow-hidden"
                  style={{
                    background: 'var(--tint-04)',
                    border: isToday ? '1px solid rgba(99,102,241,0.3)' : '1px solid var(--tint-07)',
                  }}>
                  <div className="px-4 py-2.5 flex items-center gap-2"
                    style={{ background: isToday ? 'rgba(99,102,241,0.15)' : 'var(--tint-03)' }}>
                    <p className={`text-sm font-semibold ${isToday ? 'text-indigo-400' : 'text-fg-1'}`}>
                      {tDays(DAY_KEYS[day])}
                    </p>
                    {isToday && (
                      <span className="text-xs text-indigo-300 ms-1">{t('todayLabel')}</span>
                    )}
                  </div>
                  <div className="divide-y" style={{ borderColor: 'var(--tint-05)' }}>
                    {(byDay[day] ?? []).sort((a, b) => a.start_time.localeCompare(b.start_time)).map(s => (
                      <div key={s.id} className="flex items-start gap-4 px-4 py-3">
                        <div className="w-1 self-stretch rounded-full flex-shrink-0 mt-1"
                          style={{ background: s.is_cancelled ? '#f87171' : s.class_color }} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-foreground">{s.class_name}</p>
                            {s.is_cancelled && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded"
                                style={{ background: 'rgba(239,68,68,0.2)', color: '#f87171' }}>
                                <Ban className="w-2.5 h-2.5" /> {t('cancelled')}
                              </span>
                            )}
                            {s.plan_expired && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded"
                                style={{ background: 'rgba(245,158,11,0.15)', color: '#fbbf24' }}>
                                {t('planExpiredWarning')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-xs text-fg-2 flex-wrap">
                            <span className="flex items-center gap-1 font-mono">
                              <Clock className="w-3 h-3" />{fmtTime(s.start_time)}–{fmtTime(s.end_time)}
                            </span>
                            {s.teacher_name && (
                              <span className="flex items-center gap-1">
                                <User className="w-3 h-3" />{s.teacher_name}
                              </span>
                            )}
                            {s.room && (
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3" />{s.room}
                              </span>
                            )}
                            {s.remaining_sessions != null && (
                              <span style={{ color: s.remaining_sessions <= 3 ? '#fbbf24' : undefined }}>
                                · {t('sessionsRemaining', { count: s.remaining_sessions })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Legend */}
          {schedule.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-2">
              {Array.from(new Map(schedule.map(s => [s.class_id, s])).values()).map(s => (
                <div key={s.class_id} className="flex items-center gap-2 text-xs text-fg-2">
                  <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: s.class_color }} />
                  {s.class_name}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
