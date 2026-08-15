'use client'
import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { UserCheck, Plus, Pencil, Trash2, Copy, Eye, EyeOff, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { DataTable, type Column } from '@/components/ui/data-table'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { teachersApi, type Teacher } from '@/lib/people-api'
import { settingsApi, type Speciality } from '@/lib/settings-api'

type Mode = 'create' | 'edit'

const EMPTY_FORM = { email: '', first_name: '', last_name: '', phone: '', speciality: '' }

export default function TeachersPage() {
  const t = useTranslations('admin.teachers')
  const tCommon = useTranslations('common')
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('create')
  const [editTarget, setEditTarget] = useState<Teacher | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [createdPassword, setCreatedPassword] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async (q?: string) => {
    setIsLoading(true)
    try {
      const [teacherList, specList] = await Promise.all([
        teachersApi.list(q),
        settingsApi.specialities.list(),
      ])
      setTeachers(teacherList)
      setSpecialities(specList)
    } catch {
      toast.error(tCommon('loadFailed'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openCreate = () => {
    setMode('create')
    setForm(EMPTY_FORM)
    setCreatedPassword(null)
    setEditTarget(null)
    setDialogOpen(true)
  }

  const openEdit = (t: Teacher) => {
    setMode('edit')
    setEditTarget(t)
    setForm({ email: t.email, first_name: t.first_name, last_name: t.last_name, phone: t.phone, speciality: t.speciality })
    setCreatedPassword(null)
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.email || !form.first_name || !form.last_name || !form.phone || !form.speciality) {
      toast.error(tCommon('required'))
      return
    }
    setSaving(true)
    try {
      if (mode === 'create') {
        const result = await teachersApi.create(form)
        setTeachers(prev => [result, ...prev])
        setCreatedPassword(result._password)
        toast.success(t('toastCreated'))
      } else if (editTarget) {
        const updated = await teachersApi.update(editTarget.id, form)
        setTeachers(prev => prev.map(tch => tch.id === updated.id ? updated : tch))
        toast.success(t('toastUpdated'))
        setDialogOpen(false)
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { email?: string[] } } })?.response?.data?.email?.[0] ?? tCommon('saveFailed')
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await teachersApi.delete(deleteTarget.id)
      setTeachers(prev => prev.filter(tch => tch.id !== deleteTarget.id))
      toast.success(t('toastDeleted'))
      setDeleteTarget(null)
    } catch {
      toast.error(tCommon('deleteFailed'))
    } finally {
      setDeleting(false)
    }
  }

  const columns: Column<Teacher>[] = [
    {
      key: 'full_name',
      header: t('tableName'),
      render: (tch) => (
        <div>
          <p className="font-medium text-foreground">{tch.full_name}</p>
          <p className="text-xs text-fg-3">{tch.email}</p>
        </div>
      ),
    },
    { key: 'speciality', header: t('tableSpeciality') },
    { key: 'phone', header: t('tablePhone') },
    {
      key: 'created_at',
      header: t('tableJoined'),
      render: (tch) => <span dir="ltr">{new Date(tch.created_at).toLocaleDateString('en-GB')}</span>,
    },
    {
      key: 'actions',
      header: '',
      className: 'w-20 text-end',
      render: (tch) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-indigo-400" onClick={() => openEdit(tch)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-red-400" onClick={() => setDeleteTarget(tch)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  const f = (k: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }))

  return (
    <div>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={UserCheck}
        action={
          <Button onClick={openCreate} className="gap-2 text-foreground font-medium"
            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
            <Plus className="w-4 h-4" /> {t('addTeacher')}
          </Button>
        }
      />

      <div className="rounded-xl p-6" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
        <DataTable
          data={teachers}
          columns={columns}
          rowKey={tch => tch.id}
          searchable
          searchPlaceholder={t('searchPlaceholder')}
          onSearch={(q) => { load(q) }}
          isLoading={isLoading}
          emptyText={t('noTeachersYet')}
        />
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(v) => { if (!v) setDialogOpen(false) }}>
        <DialogContent className="sm:max-w-md" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{mode === 'create' ? t('addTeacher') : t('editTeacher')}</DialogTitle>
            <DialogDescription className="text-fg-2">
              {mode === 'create' ? t('createDescription') : t('editDescription')}
            </DialogDescription>
          </DialogHeader>

          {createdPassword ? (
            <div className="space-y-4">
              <p className="text-sm text-fg-1">{t('credentialsTitle')}</p>
              <div className="rounded-lg p-4 space-y-3" style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}>
                <div>
                  <p className="text-xs text-fg-2 mb-1">{t('email')}</p>
                  <p className="text-sm font-mono text-foreground">{form.email}</p>
                </div>
                <div>
                  <p className="text-xs text-fg-2 mb-1">{t('password')}</p>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-mono text-indigo-300 flex-1">
                      {showPassword ? createdPassword : '••••••••••••'}
                    </p>
                    <button onClick={() => setShowPassword(p => !p)} className="text-fg-2 hover:text-fg-1">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => { navigator.clipboard.writeText(createdPassword!); toast.success(tCommon('copied')) }}
                      className="text-fg-2 hover:text-fg-1">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              <p className="text-xs text-amber-400">{t('savePasswordNote')}</p>
              <Button className="w-full" onClick={() => setDialogOpen(false)}>{tCommon('done')}</Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-fg-1 text-xs">{t('firstName')} *</Label>
                  <Input value={form.first_name} onChange={f('first_name')} className="h-9 bg-foreground/5 border-border text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-fg-1 text-xs">{t('lastName')} *</Label>
                  <Input value={form.last_name} onChange={f('last_name')} className="h-9 bg-foreground/5 border-border text-foreground" />
                </div>
              </div>
              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label className="text-fg-1 text-xs">{t('email')} *</Label>
                  <Input type="email" value={form.email} onChange={f('email')} className="h-9 bg-foreground/5 border-border text-foreground" />
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-fg-1 text-xs">{t('phone')} *</Label>
                <Input value={form.phone} onChange={f('phone')} className="h-9 bg-foreground/5 border-border text-foreground" placeholder="+213 XXX XXX XXX" />
              </div>

              {/* FIX 4: Speciality dropdown from Speciality model */}
              <div className="space-y-1.5">
                <Label className="text-fg-1 text-xs">{t('speciality')} *</Label>
                {specialities.length === 0 ? (
                  <div className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs"
                    style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: '#fbbf24' }}>
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                    {t('noSpecialitiesYet')}
                  </div>
                ) : (
                  <Select
                    value={form.speciality}
                    onValueChange={v => setForm(p => ({ ...p, speciality: v ?? '' }))}
                  >
                    <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                      <SelectValue placeholder={t('selectSpeciality')} />
                    </SelectTrigger>
                    <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                      {specialities.map(s => (
                        <SelectItem key={s.id} value={s.name} className="text-fg-1 focus:bg-indigo-500/20">
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <DialogFooter>
                <Button variant="ghost" onClick={() => setDialogOpen(false)} className="text-fg-1 hover:text-foreground">{tCommon('cancel')}</Button>
                <Button onClick={handleSave} disabled={saving || specialities.length === 0} className="text-foreground"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                  {saving ? tCommon('saving') : mode === 'create' ? t('addTeacher') : tCommon('saveChanges')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription', { name: deleteTarget?.full_name ?? '' })}
        onConfirm={handleDelete}
        loading={deleting}
      />
    </div>
  )
}
