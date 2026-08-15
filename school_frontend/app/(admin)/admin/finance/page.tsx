'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts'
import { Wallet, TrendingUp, Hash, ShieldAlert, RefreshCw, BookMarked, Calendar, Receipt, CreditCard, Printer } from 'lucide-react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthStore } from '@/store/auth'
import { financeApi, invoiceApi, type FinanceStats } from '@/lib/people-api'

const CHART_COLOR = '#6366f1'
const PLAN_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#06b6d4', '#ec4899']

function StatCard({ label, value, icon: Icon, color, bg, loading }: {
  label: string; value: string; icon: React.ElementType; color: string; bg: string; loading: boolean
}) {
  return (
    <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
      <CardContent className="p-5">
        {loading ? (
          <div className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-8 w-20 mt-2" /></div>
        ) : (
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-fg-2 font-medium uppercase tracking-wider">{label}</p>
              <p className="text-2xl font-bold text-foreground mt-1 tabular-nums">{value}</p>
            </div>
            <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: bg }}>
              <Icon className="w-5 h-5" style={{ color }} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function FinancePage() {
  const t = useTranslations('admin.finance')
  const tCommon = useTranslations('common')
  const router = useRouter()
  const { user } = useAuthStore()
  const [stats, setStats] = useState<FinanceStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    if (!user) return
    if (!user.is_super_admin) {
      setDenied(true)
      setLoading(false)
      toast.error(t('accessDenied'))
      router.replace('/admin/dashboard')
      return
    }
    financeApi.stats()
      .then(setStats)
      .catch(() => toast.error(tCommon('loadFailed')))
      .finally(() => setLoading(false))
  }, [user, router, t, tCommon])

  if (denied) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-fg-2">
        <ShieldAlert className="w-10 h-10 text-red-400" />
        <p>{t('accessDenied')}</p>
      </div>
    )
  }

  const fmt = (v: string | number) => Number(v).toLocaleString()

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('subtitle')} icon={Wallet} />

      {/* Row 1 — 3 primary stats */}
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard label={t('totalRevenue')} value={stats ? `${fmt(stats.total_revenue)} ${tCommon('currency')}` : '—'}
          icon={Wallet} color="#10b981" bg="rgba(16,185,129,0.12)" loading={loading} />
        <StatCard label={t('monthlyRevenue')} value={stats ? `${fmt(stats.monthly_revenue)} ${tCommon('currency')}` : '—'}
          icon={TrendingUp} color="#6366f1" bg="rgba(99,102,241,0.12)" loading={loading} />
        <StatCard label={t('quarterlyRevenue')} value={stats ? `${fmt(stats.quarterly_revenue)} ${tCommon('currency')}` : '—'}
          icon={Calendar} color="#f59e0b" bg="rgba(245,158,11,0.12)" loading={loading} />
      </div>

      {/* Row 2 — 3 count stats */}
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard label={t('totalSubscriptions')} value={stats ? String(stats.total_subscriptions) : '—'}
          icon={Hash} color="#06b6d4" bg="rgba(6,182,212,0.12)" loading={loading} />
        <StatCard label={t('activeSubscriptions')} value={stats ? String(stats.active_subscriptions) : '—'}
          icon={BookMarked} color="#10b981" bg="rgba(16,185,129,0.12)" loading={loading} />
        <StatCard label={t('renewalCount')} value={stats ? String(stats.renewal_count) : '—'}
          icon={RefreshCw} color="#8b5cf6" bg="rgba(139,92,246,0.12)" loading={loading} />
      </div>

      {/* Row 3 — Invoice stats */}
      <div className="grid grid-cols-2 gap-4">
        <StatCard label={t('totalInvoicesThisMonth')} value={stats ? String(stats.total_invoices_this_month) : '—'}
          icon={Receipt} color="#f97316" bg="rgba(249,115,22,0.12)" loading={loading} />
        <StatCard label={t('avgInvoiceValue')} value={stats ? `${fmt(stats.avg_invoice_value)} ${tCommon('currency')}` : '—'}
          icon={CreditCard} color="#06b6d4" bg="rgba(6,182,212,0.12)" loading={loading} />
      </div>

      {/* Revenue by speciality + by level */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t('revenueBySpeciality')}</CardTitle></CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-64 w-full" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats?.revenue_by_speciality ?? []} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--tint-07)" horizontal={false} />
                  <XAxis type="number" stroke="var(--fg-3)" fontSize={11} />
                  <YAxis type="category" dataKey="speciality" stroke="var(--fg-3)" fontSize={11} width={110} />
                  <Tooltip formatter={(v) => `${fmt(Number(v))} ${tCommon('currency')}`}
                    contentStyle={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)', borderRadius: 8 }} />
                  <Bar dataKey="revenue" fill={CHART_COLOR} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t('revenueByLevel')}</CardTitle></CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-64 w-full" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats?.revenue_by_level ?? []} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--tint-07)" horizontal={false} />
                  <XAxis type="number" stroke="var(--fg-3)" fontSize={11} />
                  <YAxis type="category" dataKey="level" stroke="var(--fg-3)" fontSize={11} width={110} />
                  <Tooltip formatter={(v) => `${fmt(Number(v))} ${tCommon('currency')}`}
                    contentStyle={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)', borderRadius: 8 }} />
                  <Bar dataKey="revenue" fill="#10b981" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Revenue by plan */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t('revenueByPlan')}</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-48 w-full" /> : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={stats?.revenue_by_plan ?? []} margin={{ left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--tint-07)" />
                <XAxis dataKey="plan_name" stroke="var(--fg-3)" fontSize={11} />
                <YAxis stroke="var(--fg-3)" fontSize={11} />
                <Tooltip
                  formatter={(v, name) => [
                    name === 'revenue' ? `${fmt(Number(v))} ${tCommon('currency')}` : v,
                    name === 'revenue' ? t('revenue') : t('subscriptionCount'),
                  ]}
                  contentStyle={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)', borderRadius: 8 }} />
                <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                  {(stats?.revenue_by_plan ?? []).map((_, i) => (
                    <Cell key={i} fill={PLAN_COLORS[i % PLAN_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* NEW vs RENEWAL revenue comparison */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t('revenueByType')}</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-40 w-full" /> : (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={stats?.revenue_by_type ?? []} margin={{ left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--tint-07)" />
                <XAxis dataKey="label" stroke="var(--fg-3)" fontSize={11} />
                <YAxis stroke="var(--fg-3)" fontSize={11} />
                <Tooltip formatter={(v) => `${fmt(Number(v))} ${tCommon('currency')}`}
                  contentStyle={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)', borderRadius: 8 }} />
                <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                  <Cell fill="#10b981" />
                  <Cell fill="#6366f1" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Revenue trend — 12 months */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t('revenueTrend12')}</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-64 w-full" /> : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={stats?.revenue_trend ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--tint-07)" />
                <XAxis dataKey="month" stroke="var(--fg-3)" fontSize={11} />
                <YAxis stroke="var(--fg-3)" fontSize={11} />
                <Tooltip formatter={(v) => `${fmt(Number(v))} ${tCommon('currency')}`}
                  contentStyle={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)', borderRadius: 8 }} />
                <Line type="monotone" dataKey="revenue" stroke={CHART_COLOR} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Top teachers */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t('topTeachers')}</CardTitle></CardHeader>
        <CardContent>
          {loading ? <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[480px]">
                <thead>
                  <tr className="text-fg-3 text-xs" style={{ borderBottom: '1px solid var(--tint-06)' }}>
                    <th className="text-start py-2">{t('teacherName')}</th>
                    <th className="text-start py-2">{t('speciality')}</th>
                    <th className="text-start py-2">{t('studentCount')}</th>
                    <th className="text-end py-2">{t('revenue')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(stats?.top_teachers ?? []).map((row, i) => (
                    <tr key={i} className="border-b last:border-b-0" style={{ borderColor: 'var(--tint-05)' }}>
                      <td className="py-2.5 text-foreground font-medium">{row.teacher_name}</td>
                      <td className="py-2.5 text-fg-2">{row.speciality}</td>
                      <td className="py-2.5 text-fg-2">{row.student_count}</td>
                      <td className="py-2.5 text-end text-foreground font-semibold">{fmt(row.revenue)} {tCommon('currency')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent invoices */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">{t('recentInvoices')}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[680px]">
                <thead>
                  <tr className="text-fg-3 text-xs" style={{ borderBottom: '1px solid var(--tint-06)' }}>
                    <th className="text-start py-2">N° Facture</th>
                    <th className="text-start py-2">{t('studentName')}</th>
                    <th className="text-start py-2">Type</th>
                    <th className="text-start py-2">Matières</th>
                    <th className="text-end py-2">{t('price')}</th>
                    <th className="text-end py-2">{t('dateAssigned')}</th>
                    <th className="text-end py-2" />
                  </tr>
                </thead>
                <tbody>
                  {(stats?.recent_invoices ?? []).map((inv, i) => (
                    <tr key={inv.id} className="border-b last:border-b-0 hover:bg-white/[0.02] transition-colors"
                      style={{ borderColor: 'var(--tint-05)' }}>
                      <td className="py-2.5">
                        <span className="font-mono text-xs font-semibold text-indigo-400">{inv.invoice_number}</span>
                      </td>
                      <td className="py-2.5 text-foreground font-medium">{inv.student_name}</td>
                      <td className="py-2.5">
                        <Badge className="text-[10px]" style={inv.invoice_type === 'NEW'
                          ? { background: 'rgba(16,185,129,0.12)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }
                          : { background: 'rgba(99,102,241,0.12)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.2)' }}>
                          {inv.invoice_type === 'NEW' ? 'Nouvelle' : 'Renouvellement'}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-fg-2 text-xs truncate max-w-[200px]">
                        {inv.subjects || `${inv.lines_count} mat.`}
                      </td>
                      <td className="py-2.5 text-end font-semibold text-foreground tabular-nums">
                        {fmt(inv.total_amount)} {tCommon('currency')}
                      </td>
                      <td className="py-2.5 text-end text-fg-3">
                        <span dir="ltr">{new Date(inv.created_at).toLocaleDateString('en-GB')}</span>
                      </td>
                      <td className="py-2.5 text-end">
                        <button onClick={async () => { try { await invoiceApi.openPdf(inv.id) } catch { toast.error(tCommon('actionFailed')) } }}
                          className="p-1 rounded text-fg-3 hover:text-indigo-400 transition-colors"
                          title="Imprimer la facture">
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
