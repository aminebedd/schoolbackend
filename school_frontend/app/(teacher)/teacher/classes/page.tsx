'use client'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { BookOpen, Clock, MapPin, Users, ChevronDown, ChevronUp, Ban, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'
import { classesApi, scheduleApi, fmtTime, type ClassItem, type ScheduleSlot } from '@/lib/classes-api'

// Django day_of_week: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

function nextOccurrence(djangoDay: number): string {
  // Django: 0=Mon…6=Sun; JS Date: 0=Sun…6=Sat
  const jsDay = (djangoDay + 1) % 7
  const today = new Date()
  const diff = (jsDay - today.getDay() + 7) % 7
  const d = new Date(today)
  d.setDate(today.getDate() + diff)
  return d.toISOString().split('T')[0]
}

interface CancelState {
  open: boolean
  slot: ScheduleSlot | null
  cls: ClassItem | null
  date: string
  reason: string
}

export default function TeacherClassesPage() {
  const t = useTranslations('teacher.classes')
  const tCommon = useTranslations('common')
  const tDays = useTranslations('admin.timetable.days')
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const [cancelState, setCancelState] = useState<CancelState>({
    open: false, slot: null, cls: null, date: '', reason: '',
  })
  const [cancelling, setCancelling] = useState(false)

  useEffect(() => {
    classesApi.myClasses()
      .then(data => {
        setClasses(data)
        if (data.length > 0) setExpanded({ [data[0].id]: true })
      })
      .catch(() => toast.error(t('loadFailed')))
      .finally(() => setLoading(false))
  }, [])

  const toggle = (id: number) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }))

  const byDay = (cls: ClassItem) => {
    const map: Record<number, typeof cls.schedules> = {}
    cls.schedules.forEach(s => { (map[s.day_of_week] ??= []).push(s) })
    return map
  }

  const openCancel = (slot: ScheduleSlot, cls: ClassItem) => {
    setCancelState({ open: true, slot, cls, date: nextOccurrence(slot.day_of_week), reason: '' })
  }

  const handleCancel = async () => {
    const { slot, date, reason } = cancelState
    if (!slot || !date) return
    setCancelling(true)
    try {
      const result = await scheduleApi.cancel(slot.id, date, reason || undefined)
      toast.success(result.detail)
      setCancelState(s => ({ ...s, open: false }))
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      toast.error(msg ?? t('cancelFailed'))
    } finally {
      setCancelling(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded animate-pulse" style={{ background: 'var(--tint-06)' }} />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)' }} />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitleCount', { count: classes.length })}
        icon={BookOpen}
      />

      {classes.length === 0 ? (
        <div className="text-center py-16">
          <BookOpen className="w-10 h-10 mx-auto mb-3 text-fg-4" />
          <p className="text-fg-2">{t('noClassesAssigned')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {classes.map(cls => {
            const isOpen = !!expanded[cls.id]
            const schedule = byDay(cls)

            return (
              <div key={cls.id} className="rounded-xl overflow-hidden"
                style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
                {/* Class header */}
                <button className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-foreground/[0.02] transition-colors"
                  onClick={() => toggle(cls.id)}>
                  <div className="w-3 h-10 rounded-sm flex-shrink-0" style={{ background: cls.color }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-foreground">{cls.name}</h3>
                      <Badge className="text-xs" style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>
                        {cls.level_display}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-fg-3">
                      <span className="flex items-center gap-1"><Users className="w-3 h-3" />{t('studentsCount', { count: cls.student_count })}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{t('sessionsPerWeek', { count: cls.schedules.length })}</span>
                    </div>
                  </div>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-fg-2" /> : <ChevronDown className="w-4 h-4 text-fg-2" />}
                </button>

                {isOpen && (
                  <div className="border-t" style={{ borderColor: 'var(--tint-06)' }}>
                    <div className="grid grid-cols-1 xl:grid-cols-2 divide-x"
                      style={{ borderColor: 'var(--tint-06)' }}>
                      {/* Weekly schedule table */}
                      <div className="p-5">
                        <p className="text-xs font-semibold text-fg-2 uppercase tracking-wider mb-3">{t('weeklySchedule')}</p>
                        {cls.schedules.length === 0 ? (
                          <p className="text-sm text-fg-4">{t('noSchedule')}</p>
                        ) : (
                          <div className="grid grid-cols-5 gap-1">
                            {[0, 1, 2, 3, 4].map(day => (
                              <div key={day}>
                                <div className="text-center py-1.5 rounded-t text-xs font-medium"
                                  style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8' }}>
                                  {tDays(DAY_KEYS[day])}
                                </div>
                                <div className="min-h-[60px] rounded-b p-1 space-y-1" style={{ background: 'var(--tint-03)' }}>
                                  {(schedule[day] ?? []).map(slot => (
                                    <div key={slot.id} className="rounded px-1 py-1 group"
                                      style={{ background: `${cls.color}20`, border: `1px solid ${cls.color}40` }}>
                                      <p className="text-xs font-mono text-center" style={{ color: cls.color }}>{fmtTime(slot.start_time)}</p>
                                      {slot.room && <p className="text-[10px] text-fg-3 text-center">{slot.room}</p>}
                                      <button
  onClick={() => openCancel(slot, cls)}
  className="mt-1 w-full flex items-center justify-center gap-0.5 text-[10px] text-red-600 hover:text-red-800 transition-colors"
  title={t('cancelSession')}
>
  <Ban className="w-2.5 h-2.5" /> {tCommon('cancel')}
</button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Student list */}
                      <div className="p-5">
                        <p className="text-xs font-semibold text-fg-2 uppercase tracking-wider mb-3">
                          {t('studentsHeader', { count: cls.student_count })}
                        </p>
                        {!cls.students?.length ? (
                          <p className="text-sm text-fg-4">{t('noStudentsEnrolled')}</p>
                        ) : (
                          <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
                            {cls.students.map(s => (
                              <div key={s.id} className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg"
                                style={{ background: 'var(--tint-03)' }}>
                                <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold text-foreground"
                                  style={{ background: cls.color }}>
                                  {s.full_name[0]}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm text-foreground truncate">{s.full_name}</p>
                                  <p className="text-xs text-fg-3">{s.level_display}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* ── Cancel Session Dialog ─────────────────────────────────────────────── */}
      <Dialog open={cancelState.open} onOpenChange={v => !v && setCancelState(s => ({ ...s, open: false }))}>
        <DialogContent className="sm:max-w-sm" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{t('cancelDialogTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">
              {cancelState.cls?.name} — {cancelState.slot ? tDays(DAY_KEYS[cancelState.slot.day_of_week]) : ''}{' '}
              {cancelState.slot ? fmtTime(cancelState.slot.start_time) : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {/* Notification warning */}
            <div className="flex items-start gap-2.5 rounded-lg px-3 py-2.5"
              style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)' }}>
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-300">
                {t('cancelWarning', { count: cancelState.cls?.student_count ?? 0 })}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('dateLabel')}</Label>
              <Input
                type="date"
                value={cancelState.date}
                onChange={e => setCancelState(s => ({ ...s, date: e.target.value }))}
                className="h-9 bg-foreground/5 border-border text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('reasonLabel')}</Label>
              <Textarea
                value={cancelState.reason}
                onChange={e => setCancelState(s => ({ ...s, reason: e.target.value }))}
                placeholder={t('reasonPlaceholder')}
                className="min-h-[72px] bg-foreground/5 border-border text-foreground placeholder:text-fg-4 resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCancelState(s => ({ ...s, open: false }))} className="text-fg-1">
              {tCommon('back')}
            </Button>
            <Button
              onClick={handleCancel}
              disabled={cancelling || !cancelState.date}
              className="gap-2 text-foreground"
              style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
            >
              <Ban className="w-3.5 h-3.5" />
              {cancelling ? t('cancelling') : t('cancelButton')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
