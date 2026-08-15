'use client'
import { useEffect, useState, useCallback } from 'react'
import { CalendarRange, Plus, Pencil, Trash2, MapPin, User } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslations } from 'next-intl'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  timetableApi, classesApi, fmtTime,
  ALG_DAYS,
  type TimetableSlot, type ClassItem,
} from '@/lib/classes-api'

// Django day_of_week: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun
const DAY_VALUE_KEYS: Record<number, string> = {
  6: 'sunday', 0: 'monday', 1: 'tuesday', 2: 'wednesday', 3: 'thursday', 4: 'friday', 5: 'saturday',
}
const ALG_DAY_VALUES = [6, 0, 1, 2, 3, 4, 5]

const HOURS = Array.from({ length: 12 }, (_, i) => i + 8) // 08:00–19:00

function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function pad(n: number) { return String(n).padStart(2, '0') }

const EMPTY_FORM = { class_ref: '', day_of_week: '', start_time: '08:00', end_time: '09:00', room: '' }

export default function TimetablePage() {
  const t = useTranslations('admin.timetable')
  const tc = useTranslations('common')
  const ALG_DAY_OPTIONS = ALG_DAY_VALUES.map(value => ({ value, label: t(`days.${DAY_VALUE_KEYS[value]}`) }))
  const [slots, setSlots] = useState<TimetableSlot[]>([])
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<TimetableSlot | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<TimetableSlot | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [slotsData, classesData] = await Promise.all([
        timetableApi.list(),
        classesApi.list(),
      ])
      setSlots(slotsData)
      setClasses(classesData)
    } catch {
      toast.error(tc('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [tc])

  useEffect(() => { load() }, [load])

  // Group slots by day_of_week
  const byDay: Record<number, TimetableSlot[]> = {}
  slots.forEach(s => { (byDay[s.day_of_week] ??= []).push(s) })

  const openCreate = () => {
    setEditTarget(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  const openEdit = (slot: TimetableSlot) => {
    setEditTarget(slot)
    setForm({
      class_ref: String(slot.class_ref),
      day_of_week: String(slot.day_of_week),
      start_time: slot.start_time.slice(0, 5),
      end_time: slot.end_time.slice(0, 5),
      room: slot.room ?? '',
    })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.class_ref || !form.day_of_week || !form.start_time || !form.end_time) {
      toast.error(tc('required'))
      return
    }
    if (form.start_time >= form.end_time) {
      toast.error(tc('errorGeneric'))
      return
    }
    setSaving(true)
    try {
      const payload = {
        class_ref: parseInt(form.class_ref),
        day_of_week: parseInt(form.day_of_week),
        start_time: form.start_time,
        end_time: form.end_time,
        room: form.room || undefined,
      }
      if (editTarget) {
        const updated = await timetableApi.update(editTarget.id, payload)
        setSlots(prev => prev.map(s => s.id === updated.id ? updated : s))
        toast.success(t('toastUpdated'))
      } else {
        const created = await timetableApi.create(payload)
        setSlots(prev => [...prev, created])
        toast.success(t('toastCreated'))
      }
      setDialogOpen(false)
    } catch {
      toast.error(tc('saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await timetableApi.delete(deleteTarget.id)
      setSlots(prev => prev.filter(s => s.id !== deleteTarget.id))
      toast.success(t('toastDeleted'))
      setDeleteTarget(null)
    } catch {
      toast.error(tc('deleteFailed'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={CalendarRange}
        action={
          <Button onClick={openCreate} className="gap-2 text-foreground font-medium"
            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
            <Plus className="w-4 h-4" /> {t('addSession')}
          </Button>
        }
      />

      {/* ── Weekly Grid ────────────────────────────────────────────────────── */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>

        {/* Day headers */}
        <div className="grid" style={{ gridTemplateColumns: `64px repeat(5, 1fr)`, background: 'var(--tint-05)' }}>
          <div className="px-2 py-3" style={{ borderBottom: '1px solid var(--tint-06)' }} />
          {ALG_DAYS.map((day, i) => {
            const dayLabel = t(`days.${DAY_VALUE_KEYS[day]}`)
            return (
              <div key={day} className="px-3 py-3 text-center"
                style={{
                  borderBottom: '1px solid var(--tint-06)',
                  borderInlineStart: '1px solid var(--tint-06)',
                  background: 'var(--surface-header)',
                }}>
                <p className="text-xs font-semibold uppercase tracking-wider text-fg-2">
                  {dayLabel}
                </p>
              </div>
            )
          })}
        </div>

        {/* Time rows */}
        {loading ? (
          <div className="py-16 text-center text-fg-4 text-sm">{tc('loading')}</div>
        ) : (
          HOURS.map(hour => (
            <div key={hour} className="grid"
              style={{ gridTemplateColumns: `64px repeat(5, 1fr)`, minHeight: '60px', borderTop: '1px solid var(--tint-04)' }}>
              {/* Hour label */}
              <div className="flex items-start justify-center pt-2 text-xs text-fg-4 font-mono flex-shrink-0"
                style={{ background: 'var(--surface-cell-1)' }}>
                {pad(hour)}:00
              </div>

              {ALG_DAYS.map((day, dayIdx) => {
                const daySessions = (byDay[day] ?? []).filter(s => {
                  const st = timeToMinutes(s.start_time)
                  const et = timeToMinutes(s.end_time)
                  return st < (hour + 1) * 60 && et > hour * 60
                })
                return (
                  <div key={day} className="relative p-0.5 min-h-[60px]"
                    style={{
                      borderInlineStart: '1px solid var(--tint-04)',
                      background: dayIdx % 2 === 0 ? 'var(--surface-cell-0)' : 'transparent',
                    }}>
                    {daySessions.map(s => {
                      const startMin = timeToMinutes(s.start_time)
                      if (Math.floor(startMin / 60) !== hour) return null
                      const durationHours = (timeToMinutes(s.end_time) - startMin) / 60
                      return (
                        <div key={s.id}
                          className="rounded-lg p-2 overflow-hidden group relative"
                          style={{
                            background: `${s.class_color}18`,
                            border: `1px solid ${s.class_color}40`,
                            minHeight: `${Math.max(durationHours * 60 - 4, 52)}px`,
                          }}>
                          <p className="text-xs font-semibold truncate" style={{ color: s.class_color }}>
                            {s.class_name}
                          </p>
                          <p className="text-[10px] text-fg-2 font-mono mt-0.5">
                            {fmtTime(s.start_time)}–{fmtTime(s.end_time)}
                          </p>
                          {s.teacher_name && (
                            <p className="text-[10px] text-fg-3 flex items-center gap-0.5 mt-0.5 truncate">
                              <User className="w-2.5 h-2.5 flex-shrink-0" />{s.teacher_name}
                            </p>
                          )}
                          {s.room && (
                            <p className="text-[10px] text-fg-3 flex items-center gap-0.5 truncate">
                              <MapPin className="w-2.5 h-2.5 flex-shrink-0" />{s.room}
                            </p>
                          )}
                          {/* Edit/Delete overlay */}
                          <div className="absolute top-1 end-1 hidden group-hover:flex items-center gap-0.5">
                            <button
                              onClick={() => openEdit(s)}
                              className="w-5 h-5 rounded flex items-center justify-center transition-colors"
                              style={{ background: 'rgba(99,102,241,0.3)' }}
                            >
                              <Pencil className="w-2.5 h-2.5 text-indigo-300" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(s)}
                              className="w-5 h-5 rounded flex items-center justify-center transition-colors"
                              style={{ background: 'rgba(239,68,68,0.3)' }}
                            >
                              <Trash2 className="w-2.5 h-2.5 text-red-300" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          ))
        )}
      </div>

      {/* ── Add / Edit Dialog ───────────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={v => !v && setDialogOpen(false)}>
        <DialogContent className="sm:max-w-md" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {editTarget ? t('editSession') : t('addSession')}
            </DialogTitle>
            <DialogDescription className="text-fg-2">
              {editTarget ? t('editDialogDescription') : t('addDialogDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {/* Class */}
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('class')} *</Label>
              <Select value={form.class_ref} onValueChange={v => setForm(p => ({ ...p, class_ref: v ?? '' }))}>
                <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                  <SelectValue placeholder={t('selectClassPlaceholder')} />
                </SelectTrigger>
                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                  {classes.map(c => (
                    <SelectItem key={c.id} value={String(c.id)} className="text-fg-1 focus:bg-indigo-500/20">
                      {c.name}
                      {c.teacher_name ? ` — ${c.teacher_name}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Day */}
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('day')} *</Label>
              <Select value={form.day_of_week} onValueChange={v => setForm(p => ({ ...p, day_of_week: v ?? '' }))}>
                <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                  <SelectValue placeholder={t('selectDayPlaceholder')} />
                </SelectTrigger>
                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                  {ALG_DAY_OPTIONS.map(d => (
                    <SelectItem key={d.value} value={String(d.value)} className="text-fg-1 focus:bg-indigo-500/20">
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Times */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('startTime')} *</Label>
                <Input
                  type="time"
                  value={form.start_time}
                  onChange={e => setForm(p => ({ ...p, start_time: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('endTime')} *</Label>
                <Input
                  type="time"
                  value={form.end_time}
                  onChange={e => setForm(p => ({ ...p, end_time: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground"
                />
              </div>
            </div>

            {/* Room */}
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('room')}</Label>
              <Input
                value={form.room}
                onChange={e => setForm(p => ({ ...p, room: e.target.value }))}
                placeholder={t('roomPlaceholder')}
                className="h-9 bg-foreground/5 border-border text-foreground"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDialogOpen(false)} className="text-fg-1">
              {tc('cancel')}
            </Button>
            <Button onClick={handleSave} disabled={saving} className="text-foreground"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {saving ? tc('saving') : editTarget ? tc('save') : tc('add')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={v => !v && setDeleteTarget(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription')}
        onConfirm={handleDelete}
        loading={deleting}
      />
    </div>
  )
}
