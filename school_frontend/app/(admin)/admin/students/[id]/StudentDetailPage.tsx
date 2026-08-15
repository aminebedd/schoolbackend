'use client'
import { useEffect, useState, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Plus, RefreshCw, BookOpen, Printer, X, UserPlus, Eye, EyeOff, Copy } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  SelectGroup, SelectLabel,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  studentsApi, plansApi, invoiceApi,
  type Student, type StudentPlan, type Plan, type Invoice,
} from '@/lib/people-api'
import { classesApi, type ClassItem } from '@/lib/classes-api'

interface AddRow { classId: number | null; planId: number | null }

export default function StudentDetailPage() {
  const router = useRouter()
  const pathname = usePathname()
  const segments = pathname.split('/').filter(Boolean)
  const rawId = segments[segments.length - 1]
  const studentId = rawId && rawId !== '_' ? parseInt(rawId) : 0
  const tDetail = useTranslations('admin.studentDetail')
  const tInvoices = useTranslations('admin.invoices')
  const tCommon = useTranslations('common')
  const tStudents = useTranslations('admin.students')

  const [student, setStudent] = useState<Student | null>(null)
  const [plans, setPlans] = useState<StudentPlan[]>([])
  const [allClasses, setAllClasses] = useState<ClassItem[]>([])
  const [allPlans, setAllPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)

  const [activeTab, setActiveTab] = useState<'plans' | 'history'>('plans')
  const [history, setHistory] = useState<StudentPlan[]>([])
  const [summary, setSummary] = useState<{
    total_paid: number; total_purchased: number; total_used: number; total_debt: number
  } | null>(null)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)

  // Add plan multi-row dialog
  const [addOpen, setAddOpen] = useState(false)
  const [addRows, setAddRows] = useState<AddRow[]>([{ classId: null, planId: null }])
  const [adding, setAdding] = useState(false)

  // Batch renewal
  const [renewChecked, setRenewChecked] = useState<Set<number>>(new Set())
  const [renewPlanIds, setRenewPlanIds] = useState<Record<number, number | null>>({})
  const [renewConfirmOpen, setRenewConfirmOpen] = useState(false)
  const [renewing, setRenewing] = useState(false)

  // Invoice result modal
  const [invoiceResult, setInvoiceResult] = useState<{ invoice: Invoice; type: 'NEW' | 'RENEWAL' } | null>(null)
  const [printing, setPrinting] = useState(false)

  // Create account modal
  const [createAccountOpen, setCreateAccountOpen] = useState(false)
  const [accountEmail, setAccountEmail] = useState('')
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [accountCreated, setAccountCreated] = useState<{ email: string; password: string } | null>(null)
  const [showAccountPwd, setShowAccountPwd] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p, classes, plansList] = await Promise.all([
        studentsApi.get(studentId),
        studentsApi.plans(studentId),
        classesApi.list(),
        plansApi.list(),
      ])
      setStudent(s)
      setPlans(p)
      setAllClasses(classes)
      setAllPlans(plansList)
    } catch { toast.error(tCommon('loadFailed')) }
    finally { setLoading(false) }
  }, [studentId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load() }, [load])

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true)
    try {
      const h = await studentsApi.subscriptionHistory(studentId)
      setHistory(h.history)
      setSummary(h.summary)
      setHistoryLoaded(true)
    } catch { toast.error(tCommon('loadFailed')) }
    finally { setHistoryLoading(false) }
  }, [studentId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeTab === 'history' && !historyLoaded) loadHistory()
  }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived sets ──────────────────────────────────────────────────────────────

  const activePlanClassIds = new Set(plans.filter(p => p.status === 'ACTIVE').map(p => p.class_id))
  const enrolledClassIds = new Set((student?.enrolled_classes ?? []).map(c => c.id))
  const enrolledWithoutActive = (student?.enrolled_classes ?? []).filter(c => !activePlanClassIds.has(c.id))
  const newSubjectClasses = allClasses.filter(c => !enrolledClassIds.has(c.id))

  // ── Add plan (multi-row) ──────────────────────────────────────────────────────

  const openAdd = () => {
    setAddRows([{ classId: null, planId: null }])
    setAddOpen(true)
  }

  const updateRow = (i: number, field: keyof AddRow, rawVal: string | null | undefined) => {
    const value = rawVal ? parseInt(rawVal) : null
    setAddRows(prev => prev.map((r, idx) => idx === i ? { ...r, [field]: value } : r))
  }

  const alreadySelected = (classId: number, currentRowIdx: number) =>
    addRows.some((r, idx) => idx !== currentRowIdx && r.classId === classId)

  const hasActiveWarning = (classId: number | null) => classId != null && activePlanClassIds.has(classId)

  const handleBatchAdd = async () => {
    const validRows = addRows.filter(r => r.classId != null && r.planId != null)
    if (!validRows.length) { toast.error(tDetail('fillPlanInfo')); return }
    if (addRows.some(r => hasActiveWarning(r.classId))) { toast.error(tDetail('activeAlreadyWarning')); return }
    setAdding(true)
    try {
      const items = validRows.map(r => ({ class_id: r.classId!, plan_id: r.planId! }))
      const result = await studentsApi.assignPlans(studentId, items)
      setInvoiceResult({ invoice: result.invoice, type: 'NEW' })
      setAddOpen(false)
      await load()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data
      const msg = data ? String(Object.values(data).flat()[0]) : tDetail('toastAddFailed')
      toast.error(msg)
    } finally { setAdding(false) }
  }

  // ── Batch renewal ─────────────────────────────────────────────────────────────

  const renewablePlans = plans.filter(p => p.status === 'ACTIVE' || p.status === 'EXPIRED')

  const toggleRenew = (spId: number) => {
    setRenewChecked(prev => {
      const next = new Set(prev)
      if (next.has(spId)) { next.delete(spId) } else { next.add(spId) }
      return next
    })
  }

  const canConfirmRenew =
    renewChecked.size > 0 &&
    [...renewChecked].every(id => renewPlanIds[id] != null)

  const handleRenewConfirm = async () => {
    const items = [...renewChecked]
      .filter(id => renewPlanIds[id] != null)
      .map(id => {
        const sp = plans.find(p => p.id === id)!
        return { class_id: sp.class_id, plan_id: renewPlanIds[id]! }
      })
    if (!items.length) return
    setRenewing(true)
    try {
      const result = await studentsApi.renewPlans(studentId, items)
      setInvoiceResult({ invoice: result.invoice, type: 'RENEWAL' })
      setRenewConfirmOpen(false)
      setRenewChecked(new Set())
      setRenewPlanIds({})
      await load()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data
      const msg = data ? String(Object.values(data).flat()[0]) : tDetail('toastRenewFailed')
      toast.error(msg)
    } finally { setRenewing(false) }
  }

  const handlePrint = async () => {
    if (!invoiceResult) return
    setPrinting(true)
    try { await invoiceApi.openPdf(invoiceResult.invoice.id) }
    catch { toast.error(tCommon('error')) }
    finally { setPrinting(false) }
  }

  const handleCreateAccount = async () => {
    if (!accountEmail) return
    setCreatingAccount(true)
    try {
      const result = await studentsApi.createAccount(studentId, { email: accountEmail })
      setAccountCreated({ email: accountEmail, password: result._password })
      toast.success(tStudents('accountCreated'))
      await load()
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data
      const msg = data ? String(Object.values(data).flat()[0]) : tCommon('saveFailed')
      toast.error(msg)
    } finally { setCreatingAccount(false) }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-500/30 border-t-indigo-500 animate-spin" />
      </div>
    )
  }

  if (!student) return <p className="text-fg-2">{tDetail('notFound')}</p>

  const renewSelected = renewChecked.size
  const renewSummaryItems = [...renewChecked].flatMap(id => {
    const sp = plans.find(p => p.id === id)
    if (!sp) return []
    const newPlanId = renewPlanIds[id]
    const newPlan = allPlans.find(p => p.id === newPlanId)
    const debt = sp.remaining_sessions < 0 ? Math.abs(sp.remaining_sessions) : 0
    const netSessions = newPlan ? Math.max(0, newPlan.sessions - debt) : 0
    return [{ sp, newPlan, debt, netSessions }]
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="w-9 h-9 text-fg-2 hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-semibold text-foreground"
          style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
          {student.full_name[0]}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-foreground">{student.full_name}</h1>
          <p className="text-sm text-fg-2">{student.email ?? ''}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Badge className="text-xs" style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>
            {student.level_display}
          </Badge>
          <Badge className="text-xs"
            style={student.is_active
              ? { background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }
              : { background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.2)' }}>
            {student.is_active ? tDetail('statusActiveBadge') : tDetail('statusInactiveBadge')}
          </Badge>
        </div>
      </div>

      {/* No-account notice */}
      {!student.has_account && (
        <div className="flex items-center gap-3 rounded-lg px-4 py-3"
          style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}>
          <UserPlus className="w-4 h-4 text-amber-400 flex-shrink-0" />
          <p className="text-sm text-amber-300 flex-1">{tStudents('noAccountNotice')}</p>
          <Button size="sm" onClick={() => { setAccountEmail(''); setAccountCreated(null); setCreateAccountOpen(true) }}
            className="h-8 gap-1.5 text-xs text-foreground flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}>
            <UserPlus className="w-3.5 h-3.5" /> {tStudents('createAccountBtn')}
          </Button>
        </div>
      )}

      {/* Contact cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: tDetail('studentPhone'), value: student.student_phone },
          { label: tDetail('parentPhone'), value: student.parent_phone },
          { label: tDetail('phoneOptional'), value: student.optional_phone },
        ].map(({ label, value }) => (
          <Card key={label} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
            <CardContent className="p-4">
              <p className="text-xs text-fg-2 uppercase tracking-wider mb-1">{label}</p>
              <p className="text-sm text-foreground">{value || tCommon('dash')}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-lg w-fit" style={{ background: 'var(--tint-04)' }}>
        {(['plans', 'history'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="px-4 py-1.5 rounded-md text-sm font-medium transition-colors"
            style={activeTab === tab
              ? { background: 'rgba(99,102,241,0.3)', color: '#c7d2fe' }
              : { color: 'var(--fg-3)' }}>
            {tab === 'plans' ? tDetail('plansTab') : tDetail('historyTab')}
          </button>
        ))}
      </div>

      {/* Plans tab */}
      {activeTab === 'plans' && (
        <Card className="border-0" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base font-semibold text-foreground">{tDetail('plansCardTitle')}</CardTitle>
            <div className="flex items-center gap-2">
              {renewSelected > 0 && (
                <Button
                  size="sm"
                  onClick={() => setRenewConfirmOpen(true)}
                  disabled={!canConfirmRenew}
                  className="h-8 gap-1.5 text-xs text-foreground"
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tDetail('renewSelected')} ({renewSelected})
                </Button>
              )}
              <Button onClick={openAdd} size="sm" className="h-8 gap-1.5 text-xs text-foreground"
                style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                <Plus className="w-3.5 h-3.5" /> {tDetail('addPlan')}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {plans.length === 0 ? (
              <p className="text-sm text-fg-3 text-center py-8">{tDetail('noPlansYet')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-fg-3 uppercase tracking-wider border-b" style={{ borderColor: 'var(--tint-07)' }}>
                      <th className="pb-2 pr-3 font-medium text-left w-8"></th>
                      <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableSubject')}</th>
                      <th className="pb-2 pr-3 font-medium text-left">{tDetail('tablePlan')}</th>
                      <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableStatus')}</th>
                      <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableRemaining')}</th>
                      <th className="pb-2 font-medium text-left">{tDetail('renewSelected')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--tint-05)' }}>
                    {plans.map(sp => {
                      const isRenewable = sp.status === 'ACTIVE' || sp.status === 'EXPIRED'
                      const checked = renewChecked.has(sp.id)
                      const debt = sp.remaining_sessions < 0 ? Math.abs(sp.remaining_sessions) : 0
                      return (
                        <tr key={sp.id} className="align-top">
                          <td className="py-3 pr-3">
                            {isRenewable && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRenew(sp.id)}
                                className="w-4 h-4 rounded accent-indigo-500 cursor-pointer mt-0.5"
                              />
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <span className="text-foreground font-medium">{sp.class_name}</span>
                          </td>
                          <td className="py-3 pr-3">
                            <div>
                              <span className="text-fg-1">{sp.plan_name}</span>
                              <span className="text-xs text-fg-3 ml-1">({sp.plan_sessions} {tDetail('sessionsShort')})</span>
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge className="text-xs"
                              style={sp.status === 'ACTIVE'
                                ? { background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }
                                : sp.status === 'EXPIRED'
                                ? { background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.2)' }
                                : { background: 'rgba(148,163,184,0.15)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.2)' }}>
                              {sp.status === 'ACTIVE' ? tDetail('statusActive') : sp.status === 'EXPIRED' ? tDetail('statusExpired') : tDetail('statusCompleted')}
                            </Badge>
                          </td>
                          <td className="py-3 pr-3">
                            {sp.remaining_sessions < 0
                              ? <span className="text-xs text-amber-400">{tDetail('debtSessions', { count: Math.abs(sp.remaining_sessions) })}</span>
                              : <span className="text-fg-1">{tDetail('remainingSessions', { count: sp.remaining_sessions })}</span>
                            }
                          </td>
                          <td className="py-3">
                            {isRenewable && checked && (
                              <Select
                                value={renewPlanIds[sp.id] != null ? String(renewPlanIds[sp.id]) : undefined}
                                onValueChange={v => setRenewPlanIds(prev => ({ ...prev, [sp.id]: v ? parseInt(v) : null }))}>
                                <SelectTrigger className="h-8 w-44 text-xs bg-foreground/5 border-border text-foreground">
                                  <SelectValue placeholder={tDetail('choosePlanPlaceholder')} />
                                </SelectTrigger>
                                <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                                  {allPlans.map(p => (
                                    <SelectItem key={p.id} value={String(p.id)} className="text-xs text-fg-1 focus:bg-indigo-500/20">
                                      {p.name} — {p.sessions} {tDetail('sessionsShort')}
                                      {debt > 0 && ` → ${Math.max(0, p.sessions - debt)} net`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* History tab */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {historyLoading ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-6 h-6 rounded-full border-2 border-indigo-500/30 border-t-indigo-500 animate-spin" />
            </div>
          ) : (
            <>
              {summary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: tDetail('summaryTotalPaid'), value: `${Number(summary.total_paid).toLocaleString()} ${tCommon('currency')}` },
                    { label: tDetail('summaryTotalPurchased'), value: `${summary.total_purchased} ${tDetail('sessionsShort')}` },
                    { label: tDetail('summaryTotalUsed'), value: `${summary.total_used} ${tDetail('sessionsShort')}` },
                    { label: tDetail('summaryDebt'), value: `${summary.total_debt} ${tDetail('sessionsShort')}` },
                  ].map(({ label, value }) => (
                    <Card key={label} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
                      <CardContent className="p-4">
                        <p className="text-xs text-fg-2 uppercase tracking-wider mb-1">{label}</p>
                        <p className="text-sm font-semibold text-foreground">{value}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
              <Card className="border-0" style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
                <CardHeader>
                  <CardTitle className="text-base font-semibold text-foreground">{tDetail('historyTab')}</CardTitle>
                  <p className="text-xs text-fg-3">{tDetail('historySubtitle')}</p>
                </CardHeader>
                <CardContent>
                  {history.length === 0 ? (
                    <p className="text-sm text-fg-3 text-center py-8">{tDetail('noPlansYet')}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-fg-3 uppercase tracking-wider border-b" style={{ borderColor: 'var(--tint-07)' }}>
                            <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableSubject')}</th>
                            <th className="pb-2 pr-3 font-medium text-left">{tDetail('tablePlan')}</th>
                            <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableStatus')}</th>
                            <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableSessionsUsed')}</th>
                            <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableDeduction')}</th>
                            <th className="pb-2 pr-3 font-medium text-left">{tDetail('tableStartDate')}</th>
                            <th className="pb-2 font-medium text-left">{tDetail('tableEndDate')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--tint-05)' }}>
                          {history.map(sp => (
                            <tr key={sp.id}>
                              <td className="py-2.5 pr-3 text-foreground font-medium">{sp.class_name}</td>
                              <td className="py-2.5 pr-3 text-fg-1">{sp.plan_name}</td>
                              <td className="py-2.5 pr-3">
                                <Badge className="text-xs"
                                  style={sp.status === 'ACTIVE'
                                    ? { background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }
                                    : sp.status === 'EXPIRED'
                                    ? { background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.2)' }
                                    : { background: 'rgba(148,163,184,0.15)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.2)' }}>
                                  {sp.status === 'ACTIVE' ? tDetail('statusActive') : sp.status === 'EXPIRED' ? tDetail('statusExpired') : tDetail('statusCompleted')}
                                </Badge>
                              </td>
                              <td className="py-2.5 pr-3 text-fg-1">
                                {sp.total_sessions - sp.remaining_sessions} / {sp.total_sessions}
                              </td>
                              <td className="py-2.5 pr-3 text-amber-400 text-xs">
                                {sp.debt_deducted > 0 ? tDetail('deductionSessions', { count: sp.debt_deducted }) : tCommon('dash')}
                              </td>
                              <td className="py-2.5 pr-3 text-fg-3 text-xs">
                                {sp.start_date ? new Date(sp.start_date).toLocaleDateString() : tCommon('dash')}
                              </td>
                              <td className="py-2.5 text-fg-3 text-xs">
                                {sp.completed_at ? new Date(sp.completed_at).toLocaleDateString() : tCommon('dash')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* ── Add Plan Dialog (multi-row) ──────────────────────────────────────── */}
      <Dialog open={addOpen} onOpenChange={v => !v && setAddOpen(false)}>
        <DialogContent className="sm:max-w-lg" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{tDetail('addPlanTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">{tDetail('addPlanSubtitle')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {addRows.map((row, i) => {
              const selectedClass = allClasses.find(c => c.id === row.classId)
                ?? (student?.enrolled_classes ?? []).find(c => c.id === row.classId)
              const hasActive = hasActiveWarning(row.classId)
              const isNew = row.classId != null && !enrolledClassIds.has(row.classId)
              return (
                <div key={i} className="rounded-lg p-3 space-y-2" style={{ background: 'var(--tint-04)', border: hasActive ? '1px solid rgba(239,68,68,0.3)' : '1px solid var(--tint-07)' }}>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <Select
                        value={row.classId != null ? String(row.classId) : undefined}
                        onValueChange={v => updateRow(i, 'classId', v)}>
                        <SelectTrigger className="h-9 text-sm bg-foreground/5 border-border text-foreground">
                          <SelectValue placeholder={tDetail('chooseSubjectPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                          {enrolledWithoutActive.length > 0 && (
                            <SelectGroup>
                              <SelectLabel className="text-xs text-indigo-400">{tDetail('enrolledWithoutPlan')}</SelectLabel>
                              {enrolledWithoutActive.map(c => (
                                <SelectItem key={c.id} value={String(c.id)}
                                  className="text-fg-1 focus:bg-indigo-500/20"
                                  disabled={alreadySelected(c.id, i)}>
                                  <div className="flex items-center gap-2">
                                    <BookOpen className="w-3 h-3 text-indigo-400" />
                                    {c.name}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                          {newSubjectClasses.length > 0 && (
                            <SelectGroup>
                              <SelectLabel className="text-xs text-emerald-400">{tDetail('newSubjects')}</SelectLabel>
                              {newSubjectClasses.map(c => (
                                <SelectItem key={c.id} value={String(c.id)}
                                  className="text-fg-1 focus:bg-emerald-500/20"
                                  disabled={alreadySelected(c.id, i)}>
                                  <div className="flex items-center gap-2">
                                    <Plus className="w-3 h-3 text-emerald-400" />
                                    {c.name}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    {addRows.length > 1 && (
                      <Button variant="ghost" size="icon" className="w-8 h-8 text-fg-3 hover:text-red-400 flex-shrink-0"
                        onClick={() => setAddRows(prev => prev.filter((_, idx) => idx !== i))}>
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                  {hasActive && (
                    <p className="text-xs text-red-400 flex items-center gap-1">⚠ {tDetail('activeAlreadyWarning')}</p>
                  )}
                  {isNew && !hasActive && (
                    <p className="text-xs text-emerald-400 flex items-center gap-1">ℹ {tDetail('autoEnrollNote')}</p>
                  )}
                  <Select
                    value={row.planId != null ? String(row.planId) : undefined}
                    onValueChange={v => updateRow(i, 'planId', v)}>
                    <SelectTrigger className="h-9 text-sm bg-foreground/5 border-border text-foreground">
                      <SelectValue placeholder={tDetail('choosePlanPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                      {allPlans.map(p => (
                        <SelectItem key={p.id} value={String(p.id)} className="text-fg-1 focus:bg-indigo-500/20">
                          {p.name} — {p.sessions} {tDetail('sessionsShort')} — {Number(p.price).toLocaleString()} {tCommon('currency')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )
            })}
          </div>
          <Button variant="ghost" size="sm" className="w-full text-xs text-indigo-400 hover:text-indigo-300 gap-1"
            onClick={() => setAddRows(prev => [...prev, { classId: null, planId: null }])}>
            <Plus className="w-3 h-3" /> {tDetail('addAnotherSubject')}
          </Button>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAddOpen(false)} className="text-fg-1">{tCommon('cancel')}</Button>
            <Button onClick={handleBatchAdd} disabled={adding || addRows.some(r => hasActiveWarning(r.classId))}
              className="text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              {adding ? tCommon('saving') : tDetail('confirmAndInvoice')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Renew Confirmation Modal ─────────────────────────────────────────── */}
      <Dialog open={renewConfirmOpen} onOpenChange={v => !v && setRenewConfirmOpen(false)}>
        <DialogContent className="sm:max-w-md" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{tDetail('renewSummaryTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">{tDetail('renewSummarySubtitle')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {renewSummaryItems.map(({ sp, newPlan, debt, netSessions }) => (
              <div key={sp.id} className="rounded-lg p-3 space-y-2" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
                <p className="text-sm font-medium text-foreground">{sp.class_name}</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <span className="text-fg-3">{tDetail('newPlan')}</span>
                  <span className="text-fg-1">{newPlan?.name ?? tCommon('dash')}</span>
                  {debt > 0 && (
                    <>
                      <span className="text-fg-3">{tDetail('debtDeducted')}</span>
                      <span className="text-amber-400">{tDetail('deductionSessions', { count: debt })}</span>
                    </>
                  )}
                  <span className="text-fg-3">{tDetail('sessionsAvailable')}</span>
                  <span className="text-emerald-400">{netSessions} {tDetail('sessionsShort')}</span>
                  <span className="text-fg-3">{tDetail('totalToPay')}</span>
                  <span className="text-foreground font-medium">
                    {newPlan ? `${Number(newPlan.price).toLocaleString()} ${tCommon('currency')}` : tCommon('dash')}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenewConfirmOpen(false)} className="text-fg-1">{tCommon('cancel')}</Button>
            <Button onClick={handleRenewConfirm} disabled={renewing}
              className="text-foreground" style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}>
              {renewing ? tCommon('saving') : tCommon('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Create Account Modal ────────────────────────────────────────────── */}
      <Dialog open={createAccountOpen} onOpenChange={v => { if (!v) { setCreateAccountOpen(false); setAccountCreated(null) } }}>
        <DialogContent className="sm:max-w-sm" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">{tStudents('createAccountTitle')}</DialogTitle>
            <DialogDescription className="text-fg-2">{tStudents('createAccountDescription')}</DialogDescription>
          </DialogHeader>
          {accountCreated ? (
            <div className="space-y-3">
              <div className="rounded-lg p-4 space-y-3" style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}>
                <div>
                  <p className="text-xs text-fg-2 mb-1">{tStudents('email')}</p>
                  <p className="text-sm font-mono text-indigo-300">{accountCreated.email}</p>
                </div>
                <div>
                  <p className="text-xs text-fg-2 mb-1">{tStudents('password')}</p>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-mono text-indigo-300 flex-1">
                      {showAccountPwd ? accountCreated.password : '••••••••••••'}
                    </p>
                    <button onClick={() => setShowAccountPwd(p => !p)} className="text-fg-2 hover:text-foreground">
                      {showAccountPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button onClick={() => { navigator.clipboard.writeText(accountCreated!.password); toast.success(tCommon('copied')) }}
                      className="text-fg-2 hover:text-foreground"><Copy className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
              <Button className="w-full text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
                onClick={() => { setCreateAccountOpen(false); setAccountCreated(null) }}>{tCommon('done')}</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-fg-1">{tStudents('email')} *</Label>
                <Input type="email" value={accountEmail} onChange={e => setAccountEmail(e.target.value)}
                  className="h-9 bg-foreground/5 border-border text-foreground" placeholder="student@school.com" />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setCreateAccountOpen(false)} className="text-fg-1">{tCommon('cancel')}</Button>
                <Button disabled={!accountEmail || creatingAccount} onClick={handleCreateAccount}
                  className="text-foreground" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
                  {creatingAccount ? tCommon('saving') : tStudents('createAccountBtn')}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Invoice Result Modal ─────────────────────────────────────────────── */}
      <Dialog open={!!invoiceResult} onOpenChange={v => !v && setInvoiceResult(null)}>
        <DialogContent className="sm:max-w-md" style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}>
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {invoiceResult?.type === 'RENEWAL' ? tInvoices('renewedTitle') : tInvoices('addedTitle')}
            </DialogTitle>
            {invoiceResult && (
              <DialogDescription className="text-fg-2">
                {tInvoices('successSubtitle', {
                  name: invoiceResult.invoice.student_name,
                  count: invoiceResult.invoice.lines_count,
                })}
              </DialogDescription>
            )}
          </DialogHeader>
          {invoiceResult && (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-fg-1 py-1.5 border-b" style={{ borderColor: 'var(--tint-07)' }}>
                <span>{tInvoices('tableNumber')}</span>
                <span className="font-mono text-foreground">{invoiceResult.invoice.invoice_number}</span>
              </div>
              <div className="flex justify-between text-fg-1 py-1.5 border-b" style={{ borderColor: 'var(--tint-07)' }}>
                <span>{tInvoices('tableSubjects')}</span>
                <span className="text-foreground">{invoiceResult.invoice.lines_count}</span>
              </div>
              {Number(invoiceResult.invoice.debt_deducted_total) > 0 && (
                <div className="flex justify-between text-fg-1 py-1.5 border-b" style={{ borderColor: 'var(--tint-07)' }}>
                  <span>{tInvoices('debtDeducted')}</span>
                  <span className="text-amber-400">
                    -{Number(invoiceResult.invoice.debt_deducted_total).toLocaleString()} {tCommon('currency')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-fg-1 py-1.5">
                <span className="font-semibold text-foreground">{tInvoices('total')}</span>
                <span className="font-bold text-foreground text-base">
                  {Number(invoiceResult.invoice.total_amount).toLocaleString()} {tCommon('currency')}
                </span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setInvoiceResult(null)} className="text-fg-1">{tInvoices('printNo')}</Button>
            <Button onClick={handlePrint} disabled={printing}
              className="text-foreground gap-1.5" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              <Printer className="w-4 h-4" />
              {printing ? tCommon('loading') : tInvoices('printYes')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
