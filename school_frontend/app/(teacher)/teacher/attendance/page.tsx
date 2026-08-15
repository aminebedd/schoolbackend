'use client'
import { useEffect, useState, useCallback } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { ClipboardList, CheckCircle2, Eye, Clock, Users, BookOpen } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MarkAttendanceDialog } from '@/components/mark-attendance-dialog'
import { classesApi, type ClassItem } from '@/lib/classes-api'
import { attendanceApi, STATUS_CONFIG, type AttendanceRecord, type AttendanceStatus } from '@/lib/attendance-api'
import { fmtTime } from '@/lib/classes-api'

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function todayWeekday() {
  const d = new Date().getDay()
  return d === 0 ? 6 : d - 1
}

export default function TeacherAttendancePage() {
  const t = useTranslations('teacher.attendance')
  const locale = useLocale()
  const STATUS_LABELS: Record<AttendanceStatus, string> = {
    PRESENT: t('statusPresent'),
    ABSENT: t('statusAbsent'),
    LATE: t('statusLate'),
  }
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [loading, setLoading] = useState(true)
  const [markedMap, setMarkedMap] = useState<Record<number, AttendanceRecord[]>>({})
  const [dialogState, setDialogState] = useState<{
    open: boolean
    classId: number
    className: string
    classColor: string
    readonly: boolean
    existingRecords: AttendanceRecord[]
  }>({ open: false, classId: 0, className: '', classColor: '#6366f1', readonly: false, existingRecords: [] })

  const today = todayStr()
  const weekday = todayWeekday()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [allClasses, records] = await Promise.all([
        classesApi.myClasses(),
        attendanceApi.list({ date: today }),
      ])
      // Only classes that have a session today
      const todayClasses = allClasses.filter(cls =>
        cls.schedules.some(s => s.day_of_week === weekday)
      )
      setClasses(todayClasses)
      // Group records by class
      const map: Record<number, AttendanceRecord[]> = {}
      records.forEach(r => {
        (map[r.class_ref] ??= []).push(r)
      })
      setMarkedMap(map)
    } catch {
      toast.error(t('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [today, weekday])

  useEffect(() => { load() }, [load])

  const openMark = (cls: ClassItem) => setDialogState({
    open: true, classId: cls.id, className: cls.name, classColor: cls.color,
    readonly: false, existingRecords: [],
  })

  const openView = (cls: ClassItem) => setDialogState({
    open: true, classId: cls.id, className: cls.name, classColor: cls.color,
    readonly: true, existingRecords: markedMap[cls.id] ?? [],
  })

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded animate-pulse" style={{ background: 'var(--tint-06)' }} />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-28 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)' }} />
        ))}
      </div>
    )
  }

  const dateLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn',
  }).format(new Date())

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={dateLabel}
        icon={ClipboardList}
      />

      {classes.length === 0 ? (
        <div className="text-center py-20">
          <BookOpen className="w-12 h-12 mx-auto mb-3 text-fg-4" />
          <p className="text-fg-2 text-lg font-medium">{t('noClassesToday')}</p>
          <p className="text-fg-4 text-sm mt-1">{t('noSessionsToday')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {classes.map(cls => {
            const isMarked = !!(markedMap[cls.id]?.length)
            const records = markedMap[cls.id] ?? []
            const present = records.filter(r => r.status === 'PRESENT').length
            const absent  = records.filter(r => r.status === 'ABSENT').length
            const late    = records.filter(r => r.status === 'LATE').length
            const todaySlots = cls.schedules.filter(s => s.day_of_week === weekday)

            return (
              <div key={cls.id}
                className="rounded-xl p-5 relative overflow-hidden"
                style={{
                  background: 'var(--tint-04)',
                  border: isMarked
                    ? '1px solid rgba(16,185,129,0.25)'
                    : '1px solid var(--tint-07)',
                }}>
                {/* Left color bar */}
                <div className="absolute start-0 top-0 bottom-0 w-1 rounded-l-xl" style={{ background: cls.color }} />

                <div className="ps-3 flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-foreground">{cls.name}</h3>
                      <Badge className="text-xs"
                        style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>
                        {cls.level_display}
                      </Badge>
                      {isMarked && (
                        <Badge className="text-xs gap-1"
                          style={{ background: 'rgba(16,185,129,0.15)', color: '#34d399', border: '1px solid rgba(16,185,129,0.25)' }}>
                          <CheckCircle2 className="w-3 h-3" /> {t('marked')}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-2 text-xs text-fg-2 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" />{t('studentsCount', { count: cls.student_count })}
                      </span>
                      {todaySlots.map(slot => (
                        <span key={slot.id} className="flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" />
                          {fmtTime(slot.start_time)}–{fmtTime(slot.end_time)}
                          {slot.room && ` · ${slot.room}`}
                        </span>
                      ))}
                    </div>

                    {isMarked && (
                      <div className="flex gap-3 mt-2">
                        {[
                          { s: 'PRESENT', count: present },
                          { s: 'ABSENT',  count: absent  },
                          { s: 'LATE',    count: late    },
                        ].map(({ s, count }) => {
                          const cfg = STATUS_CONFIG[s as keyof typeof STATUS_CONFIG]
                          return count > 0 ? (
                            <span key={s} className="text-xs px-2 py-0.5 rounded-full"
                              style={{ background: cfg.bg, color: cfg.color }}>
                              {count} {STATUS_LABELS[s as AttendanceStatus]}
                            </span>
                          ) : null
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex-shrink-0">
                    {isMarked ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openView(cls)}
                        className="gap-1.5 text-fg-1 hover:text-foreground"
                        style={{ border: '1px solid var(--tint-10)' }}
                      >
                        <Eye className="w-3.5 h-3.5" /> {t('view')}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => openMark(cls)}
                        className="gap-1.5 text-foreground"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
                      >
                        <ClipboardList className="w-3.5 h-3.5" /> {t('markAttendance')}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <MarkAttendanceDialog
        classId={dialogState.classId}
        className={dialogState.className}
        classColor={dialogState.classColor}
        date={today}
        open={dialogState.open}
        onOpenChange={v => setDialogState(p => ({ ...p, open: v }))}
        onSuccess={() => {
          // Optimistically mark as attended before the async reload, so the
          // "Mark Attendance" button immediately flips to "View" and can't
          // be accidentally re-clicked while load() is in-flight.
          setMarkedMap(prev => ({
            ...prev,
            [dialogState.classId]: prev[dialogState.classId]?.length
              ? prev[dialogState.classId]
              : [{ status: 'PRESENT' } as AttendanceRecord],
          }))
          load()
        }}
        readonly={dialogState.readonly}
        existingRecords={dialogState.existingRecords}
      />
    </div>
  )
}
