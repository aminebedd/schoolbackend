'use client'
import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  ArrowRight, Plus, Trash2, UserMinus, UserPlus, Calendar,
  Clock, MapPin, GraduationCap, Users,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { classesApi, scheduleApi, fmtTime, type ClassItem, type ScheduleSlot } from '@/lib/classes-api'
import { studentsApi, type Student } from '@/lib/people-api'
import { PlanFieldsForm, planFieldsToPayload, EMPTY_PLAN_FIELDS, type PlanFieldsValue } from '@/components/plan-fields-form'

const SLOT_EMPTY = { day_of_week: '0', start_time: '08:00', end_time: '09:30', room: '' }

// Django day_of_week: 0=Monday … 6=Sunday — maps directly onto admin.timetable.days.* keys
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

export default function ClassDetailPage() {
  const router = useRouter()
  const pathname = usePathname()
  const t = useTranslations('admin.classDetail')
  const tc = useTranslations('common')
  const td = useTranslations('admin.timetable')
  const segments = pathname.split('/').filter(Boolean)
  const rawId = segments[segments.length - 1]
  const classId = rawId && rawId !== '_' ? parseInt(rawId) : 0

  const dayLabel = (idx: number) => td(`days.${DAY_KEYS[idx]}`)

  const [cls, setCls] = useState<ClassItem | null>(null)
  const [allStudents, setAllStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)

  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [editSlot, setEditSlot] = useState<ScheduleSlot | null>(null)
  const [slotForm, setSlotForm] = useState(SLOT_EMPTY)
  const [savingSlot, setSavingSlot] = useState(false)
  const [deleteSlot, setDeleteSlot] = useState<ScheduleSlot | null>(null)
  const [deletingSlot, setDeletingSlot] = useState(false)

  const [studentsOpen, setStudentsOpen] = useState(false)
  const [selectedStudents, setSelectedStudents] = useState<number[]>([])
  const [addingStudents, setAddingStudents] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<{ id: number; name: string } | null>(null)

  const [planQueue, setPlanQueue] = useState<Student[]>([])
  const [planForm, setPlanForm] = useState<PlanFieldsValue>(EMPTY_PLAN_FIELDS)
  const [assigningPlan, setAssigningPlan] = useState(false)

  useEffect(() => {
    Promise.all([classesApi.get(classId), studentsApi.listActive()])
      .then(([c, s]) => { setCls(c); setAllStudents(s) })
      .catch(() => toast.error(tc('loadFailed')))
      .finally(() => setLoading(false))
  }, [classId, tc])

  const openAddSlot = () => {
    setEditSlot(null)
    setSlotForm(SLOT_EMPTY)
    setScheduleOpen(true)
  }

  const openEditSlot = (slot: ScheduleSlot) => {
    setEditSlot(slot)
    setSlotForm({
      day_of_week: String(slot.day_of_week),
      start_time: slot.start_time.slice(0, 5),
      end_time: slot.end_time.slice(0, 5),
      room: slot.room,
    })
    setScheduleOpen(true)
  }

  const handleSaveSlot = async () => {
    if (!slotForm.start_time || !slotForm.end_time) { toast.error(t('timesRequired')); return }
    setSavingSlot(true)
    try {
      const payload = {
        day_of_week: parseInt(slotForm.day_of_week),
        start_time: slotForm.start_time,
        end_time: slotForm.end_time,
        room: slotForm.room,
      }
      if (editSlot) {
        const updated = await scheduleApi.update(editSlot.id, payload)
        setCls(prev => prev ? { ...prev, schedules: prev.schedules.map(s => s.id === updated.id ? updated : s) } : prev)
        toast.success(t('toastSlotUpdated'))
      } else {
        const created = await scheduleApi.create(classId, payload)
        setCls(prev => prev ? { ...prev, schedules: [...prev.schedules, created] } : prev)
        toast.success(t('toastSlotAdded'))
      }
      setScheduleOpen(false)
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, string[]> } })?.response?.data
      const msg = data ? Object.values(data).flat()[0] : tc('saveFailed')
      toast.error(String(msg))
    } finally { setSavingSlot(false) }
  }

  const handleDeleteSlot = async () => {
    if (!deleteSlot) return
    setDeletingSlot(true)
    try {
      await scheduleApi.delete(deleteSlot.id)
      setCls(prev => prev ? { ...prev, schedules: prev.schedules.filter(s => s.id !== deleteSlot.id) } : prev)
      toast.success(t('toastSlotRemoved'))
      setDeleteSlot(null)
    } catch { toast.error(tc('deleteFailed')) }
    finally { setDeletingSlot(false) }
  }

  const enrolledIds = new Set(cls?.students?.map(s => s.id) ?? [])
  const availableStudents = allStudents.filter(s => !enrolledIds.has(s.id))

  const toggleStudent = (id: number) =>
    setSelectedStudents(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const handleAddStudents = async () => {
    if (!selectedStudents.length) { toast.error(t('selectAtLeastOneStudent')); return }
    setAddingStudents(true)
    try {
      const updated = await classesApi.addStudents(classId, selectedStudents)
      setCls(updated)
      const withoutPlan = allStudents.filter(s =>
        selectedStudents.includes(s.id) && !s.plans.some(p => p.class_id === classId)
      )
      const enrolledCount = selectedStudents.length
      setSelectedStudents([])
      setStudentsOpen(false)
      toast.success(t('toastStudentsEnrolled', { count: enrolledCount }))
      if (withoutPlan.length) {
        setPlanForm({ ...EMPTY_PLAN_FIELDS })
        setPlanQueue(withoutPlan)
      }
    } catch { toast.error(t('enrollFailed')) }
    finally { setAddingStudents(false) }
  }

  const advancePlanQueue = () => {
    setPlanQueue(prev => prev.slice(1))
    setPlanForm({ ...EMPTY_PLAN_FIELDS })
  }

  const handleAssignPlan = async () => {
    const student = planQueue[0]
    if (!student) return
    const payload = planFieldsToPayload(planForm, classId)
    if (!payload) { toast.error(t('planFieldsIncomplete')); return }
    setAssigningPlan(true)
    try {
      await studentsApi.assignPlan(student.id, payload)
      toast.success(t('toastPlanAdded', { name: student.full_name }))
      advancePlanQueue()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data
      const msg = data ? String(Object.values(data).flat()[0]) : t('planAddFailed')
      toast.error(msg)
    } finally { setAssigningPlan(false) }
  }

  const handleRemoveStudent = async () => {
    if (!removeTarget) return
    try {
      const updated = await classesApi.removeStudent(classId, removeTarget.id)
      setCls(updated)
      toast.success(t('toastStudentRemoved'))
      setRemoveTarget(null)
    } catch { toast.error(tc('deleteFailed')) }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-500/30 border-t-indigo-500 animate-spin" />
      </div>
    )
  }

  if (!cls) return <p className="text-fg-2">{t('notFound')}</p>

  const byDay: Record<number, ScheduleSlot[]> = {}
  cls.schedules.forEach(s => { (byDay[s.day_of_week] ??= []).push(s) })

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label={tc('back')} className="w-9 h-9 text-fg-2 hover:text-foreground">
          <ArrowRight className="w-4 h-4" />
        </Button>
        <div className="flex items-center gap-3 flex-1">
          <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ background: cls.color }} />
          <div>
            <h1 className="text-xl font-bold text-foreground">{cls.name}</h1>
            <p className="text-sm text-fg-2">{cls.level_display}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {cls.teacher_name && (
            <Badge className="text-xs" style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>
              {cls.teacher_name}
            </Badge>
          )}
          <Badge className="text-xs" style={{ background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }}>
            {t('studentsBadge', { count: cls.student_count })}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-xl p-5 space-y-4" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-foreground">{t('weeklySchedule')}</h2>
            </div>
            <Button onClick={openAddSlot} size="sm" className="h-7 gap-1 text-xs text-foreground" style={{ background: 'rgba(99,102,241,0.3)' }}>
              <Plus className="w-3 h-3" /> {t('addSlot')}
            </Button>
          </div>
          {cls.schedules.length === 0 ? (
            <div className="text-center py-8 text-fg-4">
              <Calendar className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">{t('noSchedule')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {DAY_KEYS.map((_dayKey, dayIdx) => {
                const slots = byDay[dayIdx]
                if (!slots?.length) return null
                return (
                  <div key={dayIdx}>
                    <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-1.5">{dayLabel(dayIdx)}</p>
                    <div className="space-y-1.5">
                      {slots.map(slot => (
                        <div key={slot.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg group" style={{ background: 'var(--tint-04)' }}>
                          <Clock className="w-3.5 h-3.5 text-fg-3 flex-shrink-0" />
                          <span className="text-sm text-foreground font-mono">{fmtTime(slot.start_time)}–{fmtTime(slot.end_time)}</span>
                          {slot.room && (
                            <div className="flex items-center gap-1 text-xs text-fg-3">
                              <MapPin className="w-3 h-3" />{slot.room}
                            </div>
                          )}
                          <div className="ms-auto flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button variant="ghost" size="icon" aria-label={tc('edit')} className="w-6 h-6 text-fg-3 hover:text-indigo-400" onClick={() => openEditSlot(slot)}>
                              <Plus className="w-3 h-3 rotate-45" />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={tc('delete')} className="w-6 h-6 text-fg-3 hover:text-red-400" onClick={() => setDeleteSlot(slot)}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl p-5 space-y-4" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-foreground">
                {t('enrolledStudents')} <span className="text-fg-3 font-normal">({cls.student_count})</span>
              </h2>
            </div>
            <Button onClick={() => setStudentsOpen(true)} size="sm" className="h-7 gap-1 text-xs text-foreground" style={{ background: 'rgba(99,102,241,0.3)' }}>
              <UserPlus className="w-3 h-3" /> {t('enrollStudents')}
            </Button>
          </div>
          {!cls.students?.length ? (
            <div className="text-center py-8 text-fg-4">
              <GraduationCap className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">{t('noStudentsEnrolledYet')}</p>
            </div>
          ) : (
            <div className="space-y-1 max-h-80 overflow-y-auto pe-1">
              {cls.students.map(s => (
                <div key={s.id} className="flex items-center gap-3 px-3 py-2 rounded-lg group" style={{ background: 'var(--tint-03)' }}>
                  <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-semibold text-foreground"
                    style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                    {s.full_name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">{s.full_name}</p>
                    <p className="text-xs text-fg-3">{s.level_display}</p>
                  </div>
                  <Button variant="ghost" size="icon" aria-label={t('removeStudentTitle')}
                    className="w-6 h-6 text-fg-4 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => setRemoveTarget({ id: s.id, name: s.full_name })}>
                    <UserMinus className="w-3 h-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="sm:max-w-sm" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{editSlot ? t('editSessionTitle') : t('addSessionTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">{t('addSlotDescription', { name: cls.name })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('day')} *</Label>
              <Select value={slotForm.day_of_week} onValueChange={v => setSlotForm(p => ({ ...p, day_of_week: v ?? '0' }))}>
                <SelectTrigger className="h-9 bg-foreground/5 border-border text-foreground"><SelectValue /></SelectTrigger>
                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                  {DAY_KEYS.map((_dayKey, i) => (
                    <SelectItem key={i} value={String(i)} className="text-fg-1 focus:bg-indigo-500/20">{dayLabel(i)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('startTime')} *</Label>
                <Input type="time" value={slotForm.start_time} onChange={e => setSlotForm(p => ({ ...p, start_time: e.target.value }))} className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('endTime')} *</Label>
                <Input type="time" value={slotForm.end_time} onChange={e => setSlotForm(p => ({ ...p, end_time: e.target.value }))} className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('room')} ({tc('optional')})</Label>
              <Input value={slotForm.room} onChange={e => setSlotForm(p => ({ ...p, room: e.target.value }))} className="h-9 bg-foreground/5 border-border text-foreground" placeholder={t('roomPlaceholder')} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setScheduleOpen(false)} className="text-fg-1">{tc('cancel')}</Button>
            <Button onClick={handleSaveSlot} disabled={savingSlot} className="text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {savingSlot ? tc('saving') : editSlot ? tc('save') : t('addSessionTitle')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={studentsOpen} onOpenChange={v => { if (!v) { setStudentsOpen(false); setSelectedStudents([]) } }}>
        <DialogContent className="sm:max-w-sm" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{t('enrollStudentsTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">{t('activeStudentsAvailable', { count: availableStudents.length })}</DialogDescription>
          </DialogHeader>
          <div className="max-h-64 overflow-y-auto space-y-1 pe-1">
            {availableStudents.length === 0 ? (
              <p className="text-sm text-fg-3 text-center py-4">{t('allStudentsEnrolled')}</p>
            ) : availableStudents.map(s => {
              const sel = selectedStudents.includes(s.id)
              return (
                <button key={s.id} onClick={() => toggleStudent(s.id)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-start transition-colors"
                  style={{ background: sel ? 'rgba(99,102,241,0.15)' : 'var(--tint-03)', border: sel ? '1px solid rgba(99,102,241,0.3)' : '1px solid transparent' }}>
                  <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 transition-colors ${sel ? 'bg-indigo-500' : 'bg-foreground/10'}`}>
                    {sel && <span className="text-foreground text-xs">✓</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">{s.full_name}</p>
                    <p className="text-xs text-fg-3">{s.level_display}</p>
                  </div>
                </button>
              )
            })}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setStudentsOpen(false)} className="text-fg-1">{tc('cancel')}</Button>
            <Button onClick={handleAddStudents} disabled={addingStudents || !selectedStudents.length} className="text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {addingStudents ? t('adding') : t('enrollButton', { count: selectedStudents.length })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={planQueue.length > 0} onOpenChange={v => { if (!v) setPlanQueue([]) }}>
        <DialogContent className="sm:max-w-sm" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{t('addSubscriptionTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">
              {t('addSubscriptionPromptNamed', { name: planQueue[0]?.full_name ?? '', className: cls.name })}
            </DialogDescription>
          </DialogHeader>
          <PlanFieldsForm value={planForm} onChange={setPlanForm} />
          <DialogFooter>
            <Button variant="ghost" onClick={advancePlanQueue} className="text-fg-1">{t('skip')}</Button>
            <Button onClick={handleAssignPlan} disabled={assigningPlan} className="text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {assigningPlan ? t('adding') : tc('add')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteSlot} onOpenChange={v => !v && setDeleteSlot(null)}
        title={t('removeSessionTitle')}
        description={t('removeSessionDescriptionDay', { day: deleteSlot ? dayLabel(deleteSlot.day_of_week) : '' })}
        onConfirm={handleDeleteSlot} loading={deletingSlot}
      />
      <ConfirmDialog
        open={!!removeTarget} onOpenChange={v => !v && setRemoveTarget(null)}
        title={t('removeStudentTitle')}
        description={t('removeStudentDescription', { name: removeTarget?.name ?? '' })}
        onConfirm={handleRemoveStudent} loading={false}
      />
    </div>
  )
}
