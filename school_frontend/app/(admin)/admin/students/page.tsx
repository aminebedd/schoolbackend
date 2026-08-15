'use client'
import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import {
  GraduationCap, Plus, Pencil, Trash2, Copy, Eye, EyeOff, ExternalLink,
  ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, Printer,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { DataTable, type Column } from '@/components/ui/data-table'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  studentsApi, invoiceApi,
  type Student, type Invoice,
  type PlanInput,
} from '@/lib/people-api'
import { classesApi, type ClassItem } from '@/lib/classes-api'
import { settingsApi, type AcademicLevel } from '@/lib/settings-api'
import {
  PlanFieldsForm, planFieldsToPayload, EMPTY_PLAN_FIELDS, type PlanFieldsValue,
} from '@/components/plan-fields-form'

type EditForm = {
  first_name: string; last_name: string; student_phone: string
  parent_phone: string; optional_phone: string; level: string; email: string
}

export default function StudentsPage() {
  const t = useTranslations('admin.students')
  const tStudentDash = useTranslations('student.dashboard')
  const tTeachers = useTranslations('admin.teachers')
  const tCommon = useTranslations('common')
  const tInvoices = useTranslations('admin.invoices')
  const STEP_LABELS = [t('step1Title'), t('step2Title'), t('step3Title')]
  const [activeStudents, setActiveStudents] = useState<Student[]>([])
  const [levels, setLevels] = useState<AcademicLevel[]>([])
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [loading, setLoading] = useState(true)

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [step, setStep] = useState(1)
  const [step1, setStep1] = useState({ first_name: '', last_name: '', student_phone: '', parent_phone: '', optional_phone: '', level: '' })
  const [step2, setStep2] = useState({ email: '' })
  const [selectedClassIds, setSelectedClassIds] = useState<number[]>([])
  const [planForms, setPlanForms] = useState<Record<number, PlanFieldsValue>>({})
  const [saving, setSaving] = useState(false)
  const [createdCreds, setCreatedCreds] = useState<{ email: string; password: string } | null>(null)
  const [invoiceCreated, setInvoiceCreated] = useState<Invoice | null>(null)
  const [showPwd, setShowPwd] = useState(false)

  // Edit dialog
  const [editOpen, setEditOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Student | null>(null)
  const [editForm, setEditForm] = useState<EditForm>({
    first_name: '', last_name: '', student_phone: '', parent_phone: '',
    optional_phone: '', level: '', email: '',
  })
  const [editSaving, setEditSaving] = useState(false)

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [active, levelsData, classesData] = await Promise.all([
        studentsApi.listActive(),
        settingsApi.levels.list(), classesApi.list(),
      ])
      setActiveStudents(active)
      setLevels(levelsData)
      setClasses(classesData)
    } catch { toast.error(tCommon('loadFailed')) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  // ── Create flow ──────────────────────────────────────────────────────────────

  const openCreate = () => {
    setStep(1)
    setStep1({ first_name: '', last_name: '', student_phone: '', parent_phone: '', optional_phone: '', level: '' })
    setStep2({ email: '' })
    setSelectedClassIds([])
    setPlanForms({})
    setCreatedCreds(null)
    setInvoiceCreated(null)
    setCreateOpen(true)
  }

  const toggleClass = (id: number) => {
    setSelectedClassIds(prev => {
      if (prev.includes(id)) {
        setPlanForms(pf => {
          const next = { ...pf }
          delete next[id]
          return next
        })
        return prev.filter(x => x !== id)
      }
      setPlanForms(pf => ({ ...pf, [id]: { ...EMPTY_PLAN_FIELDS } }))
      return [...prev, id]
    })
  }

  const handleCreate = async () => {
    setSaving(true)
    try {
      const plans: PlanInput[] = []
      for (const classId of selectedClassIds) {
        const form = planForms[classId]
        if (!form) continue
        const payload = planFieldsToPayload(form, classId)
        if (payload) plans.push(payload)
      }
      const payload: Record<string, unknown> = {
        ...step1,
        ...(step2.email ? { email: step2.email } : {}),
        class_ids: selectedClassIds,
        plans,
      }
      const result = await studentsApi.create(payload)
      if (result._password && step2.email) {
        setCreatedCreds({ email: step2.email, password: result._password })
      } else {
        setCreatedCreds({ email: '', password: '' })
      }
      setInvoiceCreated(result.invoice ?? null)
      await load()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, string[]> } })?.response?.data
      const msg = data ? Object.values(data).flat()[0] : tCommon('saveFailed')
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  // ── Edit flow ────────────────────────────────────────────────────────────────

  const openEdit = (s: Student) => {
    setEditTarget(s)
    setEditForm({
      first_name: s.first_name, last_name: s.last_name, email: s.email ?? '',
      student_phone: s.student_phone, parent_phone: s.parent_phone,
      optional_phone: s.optional_phone, level: s.level,
    })
    setEditOpen(true)
  }

  const handleEdit = async () => {
    if (!editTarget) return
    setEditSaving(true)
    try {
      const updated = await studentsApi.update(editTarget.id, editForm)
      setActiveStudents(prev => prev.map(s => s.id === updated.id ? updated : s))
      toast.success(t('toastUpdated'))
      setEditOpen(false)
    } catch { toast.error(tCommon('saveFailed')) }
    finally { setEditSaving(false) }
  }

  // ── Delete ───────────────────────────────────────────────────────────────────

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await studentsApi.delete(deleteTarget.id)
      setActiveStudents(prev => prev.filter(s => s.id !== deleteTarget.id))
      toast.success(t('toastDeleted'))
      setDeleteTarget(null)
    } catch { toast.error(tCommon('deleteFailed')) }
    finally { setDeleting(false) }
  }

  // ── Columns ──────────────────────────────────────────────────────────────────

  const columns: Column<Student>[] = [
    {
      key: 'full_name', header: t('tableStudent'),
      render: (s) => (
        <div>
          <div className="flex items-center gap-2">
            <p className="font-medium text-foreground">{s.full_name}</p>
            {!s.has_account && (
              <Badge className="text-[10px]" style={{ background: 'rgba(245,158,11,0.1)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.2)' }}>
                {t('noAccountBadge')}
              </Badge>
            )}
          </div>
          <p className="text-xs text-fg-3">{s.email ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'level', header: t('tableLevel'),
      render: (s) => (
        <Badge className="text-xs" style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>
          {s.level_display}
        </Badge>
      ),
    },
    { key: 'parent_phone', header: t('tableParentPhone') },
    {
      key: 'plans', header: t('tablePlans'),
      render: (s) => {
        const activePlans = s.plans.filter(p => p.status === 'ACTIVE')
        return activePlans.length === 0 ? (
          <span className="text-fg-4 text-xs">{tStudentDash('noPlanShort')}</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {activePlans.map(p => (
              <Badge key={p.id} className="text-[10px]"
                style={{ background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }}>
                {p.class_name}
              </Badge>
            ))}
          </div>
        )
      },
    },
    {
      key: 'status', header: t('tableStatus'),
      render: (s) => s.is_active
        ? <span className="flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" /> {tCommon('active')}</span>
        : <span className="flex items-center gap-1 text-xs text-red-400"><AlertCircle className="w-3.5 h-3.5" /> {tCommon('expired')}</span>,
    },
    {
      key: 'actions', header: '', className: 'w-28 text-end',
      render: (s) => (
        <div className="flex items-center justify-end gap-1">
          <Link href={`/admin/students/${s.id}`}>
            <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-indigo-400">
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </Link>
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-indigo-400" onClick={() => openEdit(s)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-7 h-7 text-fg-2 hover:text-red-400" onClick={() => setDeleteTarget(s)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  const s1ok = step1.first_name && step1.last_name && step1.parent_phone && step1.level

  return (
    <div>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={GraduationCap}
        action={
          <Button onClick={openCreate} className="gap-2 text-foreground font-medium"
            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
            <Plus className="w-4 h-4" /> {t('addStudent')}
          </Button>
        }
      />

      <div className="rounded-xl p-6" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
        <DataTable data={activeStudents} columns={columns} rowKey={s => s.id}
          searchable searchPlaceholder={t('searchPlaceholder')}
          onSearch={q => studentsApi.listActive(q).then(setActiveStudents).catch(() => {})}
          isLoading={loading} emptyText={t('noStudentsYet')} />
      </div>

      {/* ── Create Multi-step Dialog ────────────────────────────────────────── */}
      <Dialog open={createOpen} onOpenChange={v => !v && setCreateOpen(false)}>
        <DialogContent className="sm:max-w-lg" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{t('addStudent')}</DialogTitle>
            <DialogDescription className="text-fg-2">
              {createdCreds ? '' : `Step ${step} of 3 — ${STEP_LABELS[step - 1]}`}
            </DialogDescription>
          </DialogHeader>

          {!createdCreds && (
            <div className="flex gap-1.5 my-1">
              {STEP_LABELS.map((_, i) => (
                <div key={i} className="h-1 flex-1 rounded-full transition-all"
                  style={{ background: i < step ? '#6366f1' : 'var(--tint-10)' }} />
              ))}
            </div>
          )}

          {createdCreds ? (
            <div className="space-y-3">
              {/* Success header */}
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(16,185,129,0.15)' }}>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{tInvoices('createdTitle')}</p>
                  <p className="text-xs text-fg-2" dir="rtl">{tInvoices('createdSubtitle')}</p>
                </div>
              </div>

              {/* Credentials (only when account was created) */}
              {createdCreds.email ? (
                <div className="rounded-lg p-4 space-y-3" style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}>
                  <p className="text-xs font-medium text-fg-1">{t('credentialsTitle')}</p>
                  <div>
                    <p className="text-xs text-fg-2 mb-1">{t('email')}</p>
                    <p className="text-sm font-mono text-indigo-300">{createdCreds.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-fg-2 mb-1">{t('password')}</p>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-mono text-indigo-300 flex-1">
                        {showPwd ? createdCreds.password : '••••••••••••'}
                      </p>
                      <button onClick={() => setShowPwd(p => !p)} className="text-fg-2 hover:text-foreground">
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <button onClick={() => { navigator.clipboard.writeText(createdCreds!.password); toast.success(tCommon('copied')) }}
                        className="text-fg-2 hover:text-foreground"><Copy className="w-4 h-4" /></button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-fg-3 italic">{t('noAccountNotice')}</p>
              )}

              {/* Invoice box */}
              {invoiceCreated && (
                <div className="rounded-xl p-4 space-y-2" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-fg-2 uppercase tracking-wider">Facture</span>
                    <span className="font-mono text-xs font-bold text-indigo-400">{invoiceCreated.invoice_number}</span>
                  </div>
                  <div className="space-y-0.5">
                    {invoiceCreated.lines.map(l => (
                      <p key={l.id} className="text-xs text-fg-2">· {l.class_name} ({l.plan_name})</p>
                    ))}
                  </div>
                  <div className="flex justify-between items-center pt-1.5" style={{ borderTop: '1px solid var(--tint-06)' }}>
                    <span className="text-xs text-fg-2">Total</span>
                    <span className="text-sm font-bold text-foreground tabular-nums">
                      {Number(invoiceCreated.total_amount).toLocaleString()} {tCommon('currency')}
                    </span>
                  </div>
                </div>
              )}

              {createdCreds.email && (
                <p className="text-xs text-amber-400">{tTeachers('savePasswordNote')}</p>
              )}

              {invoiceCreated ? (
                <>
                  <div className="text-center space-y-0.5">
                    <p className="text-xs text-fg-2">Voulez-vous imprimer la facture ?</p>
                    <p className="text-xs text-fg-2" dir="rtl">هل تريد طباعة الفاتورة ؟</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}
                      className="text-fg-1 text-xs">{tInvoices('printNo')}</Button>
                    <Button size="sm"
                      onClick={async () => {
                        try { await invoiceApi.openPdf(invoiceCreated.id) } catch { toast.error(tCommon('actionFailed')) }
                        setCreateOpen(false)
                      }}
                      className="text-foreground text-xs gap-1.5"
                      style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                      <Printer className="w-3.5 h-3.5" /> {tInvoices('printYes')}
                    </Button>
                  </div>
                </>
              ) : (
                <Button className="w-full text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
                  onClick={() => setCreateOpen(false)}>{tCommon('done')}</Button>
              )}
            </div>
          ) : step === 1 ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-fg-1">{t('firstName')} *</Label>
                  <Input value={step1.first_name} onChange={e => setStep1(p => ({ ...p, first_name: e.target.value }))}
                    className="h-9 bg-foreground/5 border-border text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-fg-1">{t('lastName')} *</Label>
                  <Input value={step1.last_name} onChange={e => setStep1(p => ({ ...p, last_name: e.target.value }))}
                    className="h-9 bg-foreground/5 border-border text-foreground" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('level')} *</Label>
                {levels.length === 0 ? (
                  <div className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs"
                    style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: '#fbbf24' }}>
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                    {t('noLevelsYet')}
                  </div>
                ) : (
                  <Select value={step1.level} onValueChange={v => setStep1(p => ({ ...p, level: v ?? '' }))}>
                    <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
                      <SelectValue placeholder={t('selectLevelPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                      {levels.map(l => (
                        <SelectItem key={l.id} value={l.name} className="text-fg-1 focus:bg-indigo-500/20">{l.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-fg-1">{t('studentPhone')}</Label>
                  <Input value={step1.student_phone} onChange={e => setStep1(p => ({ ...p, student_phone: e.target.value }))}
                    className="h-9 bg-foreground/5 border-border text-foreground" placeholder="+213 XXX XXX XXX" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-fg-1">{t('parentPhone')} *</Label>
                  <Input value={step1.parent_phone} onChange={e => setStep1(p => ({ ...p, parent_phone: e.target.value }))}
                    className="h-9 bg-foreground/5 border-border text-foreground" placeholder="+213 XXX XXX XXX" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('phoneOptional')}</Label>
                <Input value={step1.optional_phone} onChange={e => setStep1(p => ({ ...p, optional_phone: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
              <div className="flex justify-end">
                <Button disabled={!s1ok} onClick={() => setStep(2)} className="gap-2 text-foreground"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                  {tCommon('next')} <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : step === 2 ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('email')} <span className="text-fg-4">({tCommon('optional')})</span></Label>
                <Input type="email" value={step2.email} onChange={e => setStep2({ email: e.target.value })}
                  className="h-9 bg-foreground/5 border-border text-foreground" placeholder="student@school.com" />
                <p className="text-xs text-fg-3">{step2.email ? t('autoPasswordNote') : t('noAccountNotice')}</p>
              </div>
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep(1)} className="gap-2 text-fg-1">
                  <ChevronLeft className="w-4 h-4" /> {tCommon('back')}
                </Button>
                <Button onClick={() => setStep(3)} className="gap-2 text-foreground"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                  {tCommon('next')} <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : (
            /* Step 3 — Classes & Plans */
            <div className="space-y-3">
              <p className="text-xs text-fg-2">{t('selectClasses')}</p>
              <div className="space-y-1.5 max-h-72 overflow-y-auto pe-1">
                {classes.length === 0 ? (
                  <p className="text-xs text-fg-3 text-center py-4">{t('noClassesAvailable')}</p>
                ) : classes.map(c => {
                  const sel = selectedClassIds.includes(c.id)
                  return (
                    <div key={c.id} className="rounded-lg overflow-hidden" style={{ border: '1px solid var(--tint-07)' }}>
                      <button type="button" onClick={() => toggleClass(c.id)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 text-start transition-colors"
                        style={{ background: sel ? 'rgba(99,102,241,0.15)' : 'var(--tint-03)' }}>
                        <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${sel ? 'bg-indigo-500' : 'bg-foreground/10'}`}>
                          {sel && <span className="text-foreground text-xs">✓</span>}
                        </div>
                        <span className="text-sm text-foreground">{c.name}</span>
                        <span className="text-xs text-fg-3 ms-auto">{c.level_display}</span>
                      </button>
                      {sel && (
                        <div className="p-3" style={{ background: 'var(--tint-04)' }}>
                          <p className="text-xs text-fg-2 mb-2">{t('planForClass', { name: c.name })}</p>
                          <PlanFieldsForm
                            value={planForms[c.id] ?? EMPTY_PLAN_FIELDS}
                            onChange={v => setPlanForms(pf => ({ ...pf, [c.id]: v }))}
                          />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep(2)} className="gap-2 text-fg-1">
                  <ChevronLeft className="w-4 h-4" /> {tCommon('back')}
                </Button>
                <Button onClick={handleCreate} disabled={saving} className="text-foreground"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                  {saving ? tCommon('saving') : t('addStudent')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Edit Dialog ──────────────────────────────────────────────────────── */}
      <Dialog open={editOpen} onOpenChange={v => !v && setEditOpen(false)}>
        <DialogContent className="sm:max-w-lg" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{tCommon('edit')} — {t('title')}</DialogTitle>
            <DialogDescription className="text-fg-2">{editTarget?.full_name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('firstName')}</Label>
                <Input value={editForm.first_name} onChange={e => setEditForm(p => ({ ...p, first_name: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('lastName')}</Label>
                <Input value={editForm.last_name} onChange={e => setEditForm(p => ({ ...p, last_name: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
            </div>
            {editTarget?.has_account && (
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('email')}</Label>
                <Input type="email" value={editForm.email} onChange={e => setEditForm(p => ({ ...p, email: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('level')}</Label>
              {levels.length === 0 ? (
                <div className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs"
                  style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: '#fbbf24' }}>
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  {t('noLevelsYet')}
                </div>
              ) : (
                <Select value={editForm.level} onValueChange={v => setEditForm(p => ({ ...p, level: v ?? '' }))}>
                  <SelectTrigger className="h-9 bg-foreground/5 border-border text-foreground">
                    <SelectValue placeholder={t('selectLevelPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                    {levels.map(l => (
                      <SelectItem key={l.id} value={l.name} className="text-fg-1 focus:bg-indigo-500/20">{l.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('studentPhone')}</Label>
                <Input value={editForm.student_phone} onChange={e => setEditForm(p => ({ ...p, student_phone: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{t('parentPhone')}</Label>
                <Input value={editForm.parent_phone} onChange={e => setEditForm(p => ({ ...p, parent_phone: e.target.value }))}
                  className="h-9 bg-foreground/5 border-border text-foreground" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-fg-1">{t('phoneOptional')}</Label>
              <Input value={editForm.optional_phone} onChange={e => setEditForm(p => ({ ...p, optional_phone: e.target.value }))}
                className="h-9 bg-foreground/5 border-border text-foreground" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setEditOpen(false)} className="text-fg-1">{tCommon('cancel')}</Button>
            <Button onClick={handleEdit} disabled={editSaving} className="text-foreground"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {editSaving ? tCommon('saving') : tCommon('saveChanges')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={v => !v && setDeleteTarget(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription', { name: deleteTarget?.full_name ?? '' })}
        onConfirm={handleDelete}
        loading={deleting}
      />

    </div>
  )
}
