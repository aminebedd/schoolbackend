'use client'
import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { School, Plus, Pencil, Trash2, Users, Calendar } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { DataTable, type Column } from '@/components/ui/data-table'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { classesApi, CLASS_COLORS, type ClassItem } from '@/lib/classes-api'
import { teachersApi, type Teacher } from '@/lib/people-api'
import { settingsApi, type Speciality, type AcademicLevel } from '@/lib/settings-api'

const EMPTY = { name: '', level: '', speciality_id: '', teacher_id: '', color: CLASS_COLORS[0] }

export default function ClassesPage() {
  const t = useTranslations('admin.classes')
  const tCommon = useTranslations('common')
  const tStudents = useTranslations('admin.students')
  const tPlans = useTranslations('admin.plans')
  const router = useRouter()
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [levels, setLevels] = useState<AcademicLevel[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<ClassItem | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClassItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [cls, tch, spec, lvl] = await Promise.all([
        classesApi.list(), teachersApi.list(), settingsApi.specialities.list(), settingsApi.levels.list(),
      ])
      setClasses(cls)
      setTeachers(tch)
      setSpecialities(spec)
      setLevels(lvl)
    } catch { toast.error(tCommon('loadFailed')) }
    finally { setLoading(false) }
  }, [tCommon])

  useEffect(() => { load() }, [load])

  const openCreate = () => {
    setEditTarget(null)
    setForm(EMPTY)
    setDialogOpen(true)
  }

  const openEdit = (c: ClassItem) => {
    setEditTarget(c)
    setForm({
      name: c.name, level: c.level, speciality_id: c.speciality_id ? String(c.speciality_id) : '',
      teacher_id: c.teacher_id ? String(c.teacher_id) : '', color: c.color,
    })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name || !form.level) { toast.error(tCommon('required')); return }
    setSaving(true)
    try {
      const payload = {
        name: form.name,
        level: form.level,
        color: form.color,
        speciality_id: form.speciality_id ? parseInt(form.speciality_id) : null,
        teacher_id: form.teacher_id ? parseInt(form.teacher_id) : null,
      }
      if (editTarget) {
        const updated = await classesApi.update(editTarget.id, payload)
        setClasses(prev => prev.map(c => c.id === updated.id ? updated : c))
        toast.success(t('toastUpdated'))
      } else {
        const created = await classesApi.create(payload)
        setClasses(prev => [created, ...prev])
        toast.success(t('toastCreated'))
      }
      setDialogOpen(false)
    } catch { toast.error(tCommon('saveFailed')) }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await classesApi.delete(deleteTarget.id)
      setClasses(prev => prev.filter(c => c.id !== deleteTarget.id))
      toast.success(t('toastDeleted'))
      setDeleteTarget(null)
    } catch { toast.error(tCommon('deleteFailed')) }
    finally { setDeleting(false) }
  }

  const columns: Column<ClassItem>[] = [
    {
      key: 'name', header: t('tableClass'),
      render: (c) => (
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: c.color }} />
          <div>
            <p className="font-medium text-foreground">{c.name}</p>
            <p className="text-xs text-fg-3">{c.level_display}{c.speciality_name ? ` · ${c.speciality_name}` : ''}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'teacher_name', header: t('tableTeacher'),
      render: (c) => c.teacher_name
        ? <span className="text-fg-1">{c.teacher_name}</span>
        : <span className="text-fg-4 text-xs">{t('noTeacher')}</span>,
    },
    {
      key: 'student_count', header: t('tableStudents'),
      render: (c) => (
        <div className="flex items-center gap-1.5 text-fg-2">
          <Users className="w-3.5 h-3.5" />
          <span>{c.student_count}</span>
        </div>
      ),
    },
    {
      key: 'schedules', header: t('tableSessions'),
      render: (c) => (
        <div className="flex items-center gap-1.5 text-fg-2">
          <Calendar className="w-3.5 h-3.5" />
          <span>{c.schedules.length}</span>
        </div>
      ),
    },
    {
      key: 'actions', header: '', className: 'w-28 text-end',
      render: (c) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-indigo-400 hover:bg-indigo-500/10"
            onClick={() => router.push(`/admin/classes/${c.id}`)}>
            {tCommon('view')}
          </Button>
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-indigo-400" onClick={() => openEdit(c)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-red-400" onClick={() => setDeleteTarget(c)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={School}
        action={
          <Button onClick={openCreate} className="gap-2 text-foreground font-medium"
            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
            <Plus className="w-4 h-4" /> {t('addClass')}
          </Button>
        }
      />

      <div className="rounded-xl p-6" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
        <DataTable data={classes} columns={columns} rowKey={c => c.id}
          searchable searchPlaceholder={tCommon('search')}
          isLoading={loading} emptyText={t('noClassesYet')} />
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{editTarget ? t('editClass') : t('addClass')}</DialogTitle>
            <DialogDescription className="text-fg-2">
              {editTarget ? 'Update class information.' : 'Create a new class group.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('className')} *</Label>
              <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className="h-9 bg-foreground/5 border-border text-foreground" placeholder={t('classNamePlaceholder')} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{tStudents('level')} *</Label>
              <Select value={form.level} onValueChange={v => setForm(p => ({ ...p, level: v ?? '' }))}>
                <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                  <SelectValue placeholder={t('selectLevelPlaceholder')} />
                </SelectTrigger>
                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                  {levels.map(l => <SelectItem key={l.id} value={l.name} className="text-fg-1 focus:bg-indigo-500/20">{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{tPlans('tableSpeciality')}</Label>
              <Select value={form.speciality_id} onValueChange={v => setForm(p => ({ ...p, speciality_id: v ?? '' }))}>
                <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                  <SelectValue placeholder={tPlans('selectSpecialityPlaceholder')} />
                </SelectTrigger>
                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                  {specialities.map(s => (
                    <SelectItem key={s.id} value={String(s.id)} className="text-fg-1 focus:bg-indigo-500/20">{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('selectTeacher')}</Label>
              <Select value={form.teacher_id} onValueChange={v => setForm(p => ({ ...p, teacher_id: v ?? '' }))}>
                <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                  <SelectValue placeholder={t('selectTeacherOptional')} />
                </SelectTrigger>
                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                  {teachers.map(t => (
                    <SelectItem key={t.id} value={String(t.id)} className="text-fg-1 focus:bg-indigo-500/20">
                      {t.full_name} — {t.speciality}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('classColor')}</Label>
              <div className="flex gap-2 flex-wrap">
                {CLASS_COLORS.map(c => (
                  <button key={c} onClick={() => setForm(p => ({ ...p, color: c }))}
                    className="w-7 h-7 rounded-full transition-transform hover:scale-110"
                    style={{
                      background: c,
                      outline: form.color === c ? `2px solid ${c}` : 'none',
                      outlineOffset: '2px',
                    }} />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)} className="text-fg-1">{tCommon('cancel')}</Button>
            <Button onClick={handleSave} disabled={saving} className="text-foreground"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {saving ? tCommon('saving') : editTarget ? tCommon('saveChanges') : t('addClass')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={v => !v && setDeleteTarget(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription', { name: deleteTarget?.name ?? '' })}
        onConfirm={handleDelete}
        loading={deleting}
      />
    </div>
  )
}
