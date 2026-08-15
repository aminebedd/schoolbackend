'use client'
import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import {
  Settings, Plus, Pencil, Trash2, BookOpen, GraduationCap, Check, X, BookMarked, Hash,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog'
import { settingsApi, type Speciality, type AcademicLevel } from '@/lib/settings-api'
import { plansApi, type Plan } from '@/lib/people-api'

type SettingsItem = { id: number; name: string; created_at: string }

interface SectionProps {
  title: string
  subtitle: string
  icon: React.ElementType
  items: SettingsItem[]
  loading: boolean
  onCreate: (name: string) => Promise<void>
  onUpdate: (id: number, name: string) => Promise<void>
  onDelete: (id: number) => void
}

function SettingsSection({ title, subtitle, icon: Icon, items, loading, onCreate, onUpdate, onDelete }: SectionProps) {
  const t = useTranslations('admin.settings')
  const tCommon = useTranslations('common')
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [saving, setSaving] = useState(false)

  const handleAdd = async () => {
    if (!newName.trim()) return
    setSaving(true)
    try {
      await onCreate(newName.trim())
      setNewName('')
      setAdding(false)
    } finally {
      setSaving(false)
    }
  }

  const handleUpdate = async (id: number) => {
    if (!editName.trim()) return
    setSaving(true)
    try {
      await onUpdate(id, editName.trim())
      setEditingId(null)
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (item: SettingsItem) => {
    setEditingId(item.id)
    setEditName(item.name)
    setAdding(false)
  }

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4"
        style={{ borderBottom: '1px solid var(--tint-06)' }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(99,102,241,0.15)' }}>
            <Icon className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <p className="font-semibold text-foreground text-sm">{title}</p>
            <p className="text-xs text-fg-3">{subtitle}</p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={() => { setAdding(true); setEditingId(null) }}
          className="gap-1.5 text-foreground text-xs"
          style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
        >
          <Plus className="w-3.5 h-3.5" /> {t('addButton')}
        </Button>
      </div>

      {/* Add row */}
      {adding && (
        <div className="flex items-center gap-2 px-6 py-3"
          style={{ background: 'rgba(99,102,241,0.07)', borderBottom: '1px solid var(--tint-05)' }}>
          <Input
            autoFocus
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleAdd(); if (e.key === 'Escape') setAdding(false) }}
            placeholder={t('namePlaceholder')}
            className="h-8 text-sm bg-foreground/5 border-border text-foreground flex-1"
          />
          <Button size="sm" onClick={handleAdd} disabled={saving || !newName.trim()}
            className="h-8 px-3 gap-1 text-foreground text-xs" style={{ background: '#6366f1' }}>
            <Check className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAdding(false)}
            className="h-8 px-2 text-fg-2 hover:text-foreground">
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}

      {/* Items */}
      {loading ? (
        <div className="px-6 py-8 text-center text-fg-4 text-sm">{tCommon('loading')}</div>
      ) : items.length === 0 ? (
        <div className="px-6 py-8 text-center text-fg-4 text-sm">
          {t('emptyState')}
        </div>
      ) : (
        <ul>
          {items.map((item, idx) => (
            <li key={item.id}
              className="flex items-center gap-3 px-6 py-3"
              style={{
                borderBottom: idx < items.length - 1 ? '1px solid var(--tint-04)' : undefined,
              }}>
              {editingId === item.id ? (
                <>
                  <Input
                    autoFocus
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleUpdate(item.id); if (e.key === 'Escape') setEditingId(null) }}
                    className="h-8 text-sm bg-foreground/5 border-border text-foreground flex-1"
                  />
                  <Button size="sm" onClick={() => handleUpdate(item.id)} disabled={saving || !editName.trim()}
                    className="h-8 px-3 gap-1 text-foreground text-xs" style={{ background: '#6366f1' }}>
                    <Check className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}
                    className="h-8 px-2 text-fg-2 hover:text-foreground">
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm text-fg-1">{item.name}</span>
                  <span className="text-xs text-fg-4 me-2">
                    <span dir="ltr">{new Date(item.created_at).toLocaleDateString('en-GB')}</span>
                  </span>
                  <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-3 hover:text-indigo-400"
                    onClick={() => startEdit(item)}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-3 hover:text-red-400"
                    onClick={() => onDelete(item.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const EMPTY_PLAN_FORM = { name: '', sessions: '', price: '' }

function PlansSection() {
  const t = useTranslations('admin.plans')
  const tCommon = useTranslations('common')
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Plan | null>(null)
  const [form, setForm] = useState(EMPTY_PLAN_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { setPlans(await plansApi.list()) }
    catch { toast.error(tCommon('loadFailed')) }
    finally { setLoading(false) }
  }, [tCommon])

  useEffect(() => { load() }, [load])

  const openCreate = () => {
    setEditTarget(null)
    setForm(EMPTY_PLAN_FORM)
    setDialogOpen(true)
  }

  const openEdit = (p: Plan) => {
    setEditTarget(p)
    setForm({ name: p.name, sessions: String(p.sessions), price: String(p.price) })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    const sessions = parseInt(form.sessions)
    const price    = parseFloat(form.price)
    if (!form.name.trim() || isNaN(sessions) || sessions <= 0 || isNaN(price) || price < 0) {
      toast.error(t('fillAllFields'))
      return
    }
    setSaving(true)
    try {
      const payload = { name: form.name.trim(), sessions, price: String(price) }
      if (editTarget) {
        const updated = await plansApi.update(editTarget.id, payload)
        setPlans(prev => prev.map(p => p.id === updated.id ? updated : p))
        toast.success(t('toastUpdated'))
      } else {
        const created = await plansApi.create(payload)
        setPlans(prev => [created, ...prev])
        toast.success(t('toastCreated'))
      }
      setDialogOpen(false)
    } catch {
      toast.error(tCommon('saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await plansApi.delete(deleteTarget.id)
      setPlans(prev => prev.filter(p => p.id !== deleteTarget.id))
      toast.success(t('toastDeleted'))
      setDeleteTarget(null)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? tCommon('deleteFailed')
      toast.error(msg)
    } finally {
      setDeleting(false)
    }
  }

  const columns: Column<Plan>[] = [
    {
      key: 'name', header: t('planName'),
      render: p => (
        <div className="flex items-center gap-2">
          <Hash className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-foreground font-medium">{p.name}</span>
        </div>
      ),
    },
    {
      key: 'sessions', header: t('tableSessions'),
      render: p => <span className="text-fg-1">{t('sessionsSuffix', { count: p.sessions })}</span>,
    },
    {
      key: 'price', header: t('tablePrice'),
      render: p => <span className="text-foreground font-semibold">{Number(p.price).toLocaleString()} {tCommon('currency')}</span>,
    },
    {
      key: 'actions', header: '', className: 'w-20 text-end',
      render: p => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-indigo-400" onClick={() => openEdit(p)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-red-400" onClick={() => setDeleteTarget(p)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
      <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--tint-06)' }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(99,102,241,0.15)' }}>
            <BookMarked className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <p className="font-semibold text-foreground text-sm">{t('title')}</p>
            <p className="text-xs text-fg-3">{t('subtitle')}</p>
          </div>
        </div>
        <Button size="sm" onClick={openCreate}
          className="gap-1.5 text-foreground text-xs" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
          <Plus className="w-3.5 h-3.5" /> {t('addPlan')}
        </Button>
      </div>

      <div className="px-6 py-4">
        <DataTable data={plans} columns={columns} rowKey={p => p.id}
          isLoading={loading} emptyText={t('noPlansYet')} />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-sm" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{editTarget ? t('editPlanTitle') : t('newPlanTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">
              {editTarget ? t('editPlanDescription') : t('newPlanDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-fg-1 text-xs">{t('planName')} *</Label>
              <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className="h-9 bg-foreground/5 border-border text-foreground" placeholder={t('planNamePlaceholder')} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-fg-1 text-xs">{t('sessionsCount')} *</Label>
                <Input type="number" min={1} value={form.sessions}
                  onChange={e => setForm(p => ({ ...p, sessions: e.target.value }))}
                  placeholder="ex. 20"
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-fg-1 text-xs">{t('price')} *</Label>
                <Input type="number" min={0} value={form.price}
                  onChange={e => setForm(p => ({ ...p, price: e.target.value }))}
                  placeholder="ex. 5000"
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)} className="text-fg-1">{tCommon('cancel')}</Button>
            <Button onClick={handleSave} disabled={saving} className="text-foreground"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {saving ? tCommon('saving') : editTarget ? tCommon('saveChanges') : t('addPlan')}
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

export default function SettingsPage() {
  const t = useTranslations('admin.settings')
  const tCommon = useTranslations('common')
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [levels, setLevels] = useState<AcademicLevel[]>([])
  const [loadingSpec, setLoadingSpec] = useState(true)
  const [loadingLevels, setLoadingLevels] = useState(true)
  const [deleteSpec, setDeleteSpec] = useState<Speciality | null>(null)
  const [deleteLevel, setDeleteLevel] = useState<AcademicLevel | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadSpecialities = useCallback(async () => {
    setLoadingSpec(true)
    try { setSpecialities(await settingsApi.specialities.list()) }
    catch { toast.error(tCommon('loadFailed')) }
    finally { setLoadingSpec(false) }
  }, [tCommon])

  const loadLevels = useCallback(async () => {
    setLoadingLevels(true)
    try { setLevels(await settingsApi.levels.list()) }
    catch { toast.error(tCommon('loadFailed')) }
    finally { setLoadingLevels(false) }
  }, [tCommon])

  useEffect(() => { loadSpecialities(); loadLevels() }, [loadSpecialities, loadLevels])

  const createSpec = async (name: string) => {
    try {
      const created = await settingsApi.specialities.create(name)
      setSpecialities(prev => [...prev, created])
      toast.success(t('toastSpecialityAdded'))
    } catch { toast.error(t('toastCreateError')) }
  }

  const updateSpec = async (id: number, name: string) => {
    try {
      const updated = await settingsApi.specialities.update(id, name)
      setSpecialities(prev => prev.map(s => s.id === id ? updated : s))
      toast.success(tCommon('saveChanges'))
    } catch { toast.error(tCommon('saveFailed')) }
  }

  const createLevel = async (name: string) => {
    try {
      const created = await settingsApi.levels.create(name)
      setLevels(prev => [...prev, created])
      toast.success(t('toastLevelAdded'))
    } catch { toast.error(t('toastCreateError')) }
  }

  const updateLevel = async (id: number, name: string) => {
    try {
      const updated = await settingsApi.levels.update(id, name)
      setLevels(prev => prev.map(l => l.id === id ? updated : l))
      toast.success(tCommon('saveChanges'))
    } catch { toast.error(tCommon('saveFailed')) }
  }

  const handleDeleteSpec = async () => {
    if (!deleteSpec) return
    setDeleting(true)
    try {
      await settingsApi.specialities.delete(deleteSpec.id)
      setSpecialities(prev => prev.filter(s => s.id !== deleteSpec.id))
      toast.success(t('toastSpecialityDeleted'))
      setDeleteSpec(null)
    } catch { toast.error(tCommon('deleteFailed')) }
    finally { setDeleting(false) }
  }

  const handleDeleteLevel = async () => {
    if (!deleteLevel) return
    setDeleting(true)
    try {
      await settingsApi.levels.delete(deleteLevel.id)
      setLevels(prev => prev.filter(l => l.id !== deleteLevel.id))
      toast.success(t('toastLevelDeleted'))
      setDeleteLevel(null)
    } catch { toast.error(tCommon('deleteFailed')) }
    finally { setDeleting(false) }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        icon={Settings}
      />

      <Tabs defaultValue="specialities">
        <TabsList className="mb-4" style={{ background: 'var(--tint-05)' }}>
          <TabsTrigger value="specialities" className="data-[state=active]:bg-indigo-500/20 data-[state=active]:text-indigo-300 text-fg-2">
            {t('specialitiesTitle')}
          </TabsTrigger>
          <TabsTrigger value="levels" className="data-[state=active]:bg-indigo-500/20 data-[state=active]:text-indigo-300 text-fg-2">
            {t('levelsTitle')}
          </TabsTrigger>
          <TabsTrigger value="plans" className="data-[state=active]:bg-indigo-500/20 data-[state=active]:text-indigo-300 text-fg-2">
            {t('plansTabTitle')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="specialities" className="mt-0">
          <SettingsSection
            title={t('specialitiesTitle')}
            subtitle={t('specialitiesSubtitle')}
            icon={BookOpen}
            items={specialities}
            loading={loadingSpec}
            onCreate={createSpec}
            onUpdate={updateSpec}
            onDelete={(id) => setDeleteSpec(specialities.find(s => s.id === id) ?? null)}
          />
        </TabsContent>

        <TabsContent value="levels" className="mt-0">
          <SettingsSection
            title={t('levelsTitle')}
            subtitle={t('levelsSubtitle')}
            icon={GraduationCap}
            items={levels}
            loading={loadingLevels}
            onCreate={createLevel}
            onUpdate={updateLevel}
            onDelete={(id) => setDeleteLevel(levels.find(l => l.id === id) ?? null)}
          />
        </TabsContent>

        <TabsContent value="plans" className="mt-0">
          <PlansSection />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={!!deleteSpec}
        onOpenChange={v => !v && setDeleteSpec(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription', { name: deleteSpec?.name ?? '' })}
        onConfirm={handleDeleteSpec}
        loading={deleting}
      />
      <ConfirmDialog
        open={!!deleteLevel}
        onOpenChange={v => !v && setDeleteLevel(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription', { name: deleteLevel?.name ?? '' })}
        onConfirm={handleDeleteLevel}
        loading={deleting}
      />
    </div>
  )
}
