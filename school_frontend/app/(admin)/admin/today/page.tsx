'use client'
import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Clock, MapPin, Users, BookOpen, Calendar, AlertTriangle, ClipboardList } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslations, useLocale } from 'next-intl'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MarkAttendanceDialog } from '@/components/mark-attendance-dialog'
import { classesApi, fmtTime, type TodaySession } from '@/lib/classes-api'
import { attendanceApi } from '@/lib/attendance-api'

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

const LOCALE_MAP: Record<string, string> = { ar: 'ar-DZ', fr: 'fr-DZ' }

export default function TodayPage() {
  const router = useRouter()
  const t = useTranslations('admin.today')
  const tt = useTranslations('admin.timetable')
  const td = useTranslations('admin.dashboard')
  const tc = useTranslations('common')
  const locale = useLocale()
  const [sessions, setSessions] = useState<TodaySession[]>([])
  const [unmarkedIds, setUnmarkedIds] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [markDialog, setMarkDialog] = useState<{
    open: boolean; classId: number; className: string; classColor: string
  }>({ open: false, classId: 0, className: '', classColor: '#6366f1' })

  const today = new Date()
  const dayKey = DAY_KEYS[today.getDay() === 0 ? 6 : today.getDay() - 1]
  const dayName = tt(`days.${dayKey}`)
  const dateStr = new Intl.DateTimeFormat(LOCALE_MAP[locale] ?? 'en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn',
  }).format(today)

  const loadUnmarked = useCallback(async () => {
    try {
      const unmarked = await attendanceApi.unmarkedToday()
      setUnmarkedIds(new Set(unmarked.map(u => u.class_id)))
    } catch {}
  }, [])

  useEffect(() => {
    Promise.all([
      classesApi.today().then(setSessions),
      loadUnmarked(),
    ])
      .catch(() => toast.error(tc('loadFailed')))
      .finally(() => setLoading(false))
  }, [loadUnmarked, tc])

  const now = today.getHours() * 60 + today.getMinutes()

  const getSessionStatus = (s: TodaySession) => {
    if (s.is_cancelled) return 'cancelled'
    const [sh, sm] = s.start_time.split(':').map(Number)
    const [eh, em] = s.end_time.split(':').map(Number)
    const start = sh * 60 + sm
    const end = eh * 60 + em
    if (now < start) return 'upcoming'
    if (now >= start && now <= end) return 'ongoing'
    return 'done'
  }

  const statusConfig = {
    upcoming:  { label: t('statusUpcoming'),  color: '#6366f1', bg: 'rgba(99,102,241,0.15)',  dot: '#6366f1' },
    ongoing:   { label: t('statusOngoing'),   color: '#10b981', bg: 'rgba(16,185,129,0.15)',  dot: '#10b981' },
    done:      { label: t('statusDone'),      color: 'var(--fg-3)', bg: 'rgba(100,116,139,0.1)',  dot: 'var(--fg-3)' },
    cancelled: { label: t('statusCancelled'), color: '#ef4444', bg: 'rgba(239,68,68,0.15)',   dot: '#ef4444' },
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={dateStr} icon={Calendar} />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)' }} />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-20">
          <BookOpen className="w-12 h-12 mx-auto mb-3 text-fg-4" />
          <p className="text-fg-2 text-lg font-medium">{t('noClasses')}</p>
          <p className="text-fg-4 text-sm mt-1">{dayName}</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 text-sm text-fg-2 flex-wrap">
            <span>{sessions.length} session{sessions.length !== 1 ? 's' : ''} today</span>
            <span className="text-fg-4">·</span>
            <span className="text-emerald-400">{sessions.filter(s => getSessionStatus(s) === 'ongoing').length} {t('ongoing')}</span>
            <span className="text-fg-4">·</span>
            <span className="text-indigo-400">{sessions.filter(s => getSessionStatus(s) === 'upcoming').length} {t('upcoming')}</span>
            {unmarkedIds.size > 0 && (
              <>
                <span className="text-fg-4">·</span>
                <span className="flex items-center gap-1 text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t('unmarkedAlert')}
                </span>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {sessions
              .slice()
              .sort((a, b) => a.start_time.localeCompare(b.start_time))
              .map(session => {
                const status = getSessionStatus(session)
                const cfg = statusConfig[status]
                const isUnmarked = unmarkedIds.has(session.class_id)

                return (
                  <div
                    key={session.id}
                    className="rounded-xl p-5 relative overflow-hidden transition-transform hover:scale-[1.01]"
                    style={{
                      background: 'var(--tint-04)',
                      border: status === 'ongoing'
                        ? `1px solid ${session.class_color}50`
                        : isUnmarked
                        ? '1px solid rgba(239,68,68,0.25)'
                        : '1px solid var(--tint-07)',
                    }}
                  >
                    {/* Color accent bar */}
                    <div className="absolute start-0 top-0 bottom-0 w-1 rounded-s-xl"
                      style={{ background: session.class_color }} />

                    <div className="ps-2">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => router.push(`/admin/classes/${session.class_id}`)}>
                          <h3 className="font-semibold text-foreground truncate">{session.class_name}</h3>
                          <p className="text-xs text-fg-3 mt-0.5">{session.level_display}</p>
                        </div>
                        <Badge className="text-xs ms-2 flex-shrink-0"
                          style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}30` }}>
                          <span className="w-1.5 h-1.5 rounded-full inline-block me-1.5" style={{ background: cfg.dot }} />
                          {cfg.label}
                        </Badge>
                      </div>

                      <div className="space-y-1.5 mb-3">
                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-1.5 text-sm text-foreground font-mono">
                            <Clock className="w-3.5 h-3.5 text-fg-3" />
                            {fmtTime(session.start_time)} – {fmtTime(session.end_time)}
                          </div>
                          {session.room && (
                            <div className="flex items-center gap-1 text-xs text-fg-2">
                              <MapPin className="w-3 h-3" />{session.room}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-fg-2">
                            {session.teacher_name ?? <span className="text-fg-4">{td('noTeacher')}</span>}
                          </p>
                          <div className="flex items-center gap-1 text-xs text-fg-3">
                            <Users className="w-3 h-3" />{session.student_count}
                          </div>
                        </div>
                      </div>

                      {/* Expired plan warning */}
                      {session.expired_plan_count > 0 && (
                        <div className="flex items-center gap-1.5 mb-2 text-xs text-amber-400">
                          <AlertTriangle className="w-3 h-3" />
                          {session.expired_plan_count} {t('expiredPlanWarning')}
                        </div>
                      )}

                      {/* Attendance badge + action */}
                      {isUnmarked ? (
                        <div className="flex items-center justify-between pt-2"
                          style={{ borderTop: '1px solid var(--tint-06)' }}>
                          <div className="flex items-center gap-1.5 text-xs text-red-400">
                            <AlertTriangle className="w-3 h-3" /> {t('unmarkedAlert')}
                          </div>
                          <Button
                            size="sm"
                            className="h-7 px-2.5 text-xs gap-1 text-foreground"
                            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
                            onClick={e => {
                              e.stopPropagation()
                              setMarkDialog({ open: true, classId: session.class_id, className: session.class_name, classColor: session.class_color })
                            }}
                          >
                            <ClipboardList className="w-3 h-3" /> {t('mark')}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 pt-2 text-xs text-emerald-400"
                          style={{ borderTop: '1px solid var(--tint-06)' }}>
                          <ClipboardList className="w-3 h-3" /> {t('attendanceMarked')}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
          </div>
        </>
      )}

      <MarkAttendanceDialog
        classId={markDialog.classId}
        className={markDialog.className}
        classColor={markDialog.classColor}
        date={todayStr()}
        open={markDialog.open}
        onOpenChange={v => setMarkDialog(p => ({ ...p, open: v }))}
        onSuccess={loadUnmarked}
      />
    </div>
  )
}
