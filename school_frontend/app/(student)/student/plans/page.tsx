'use client'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { BookMarked, CheckCircle2, XCircle, Clock, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/page-header'
import { studentsApi, type StudentPlan } from '@/lib/people-api'
import toast from 'react-hot-toast'

function StatusBadge({ status }: { status: StudentPlan['status'] }) {
  const t = useTranslations('student.plans')
  if (status === 'ACTIVE') {
    return (
      <Badge className="text-xs" style={{ background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }}>
        {t('statusActive')}
      </Badge>
    )
  }
  if (status === 'COMPLETED') {
    return (
      <Badge className="text-xs" style={{ background: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.2)' }}>
        {t('statusCompleted')}
      </Badge>
    )
  }
  return (
    <Badge className="text-xs" style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.2)' }}>
      {t('statusExpired')}
    </Badge>
  )
}

function PlanCard({ plan }: { plan: StudentPlan }) {
  const t = useTranslations('student.plans')
  const tCommon = useTranslations('common')

  const used = plan.total_sessions - plan.remaining_sessions
  const isDebt = plan.remaining_sessions < 0
  const Icon = plan.status === 'ACTIVE' ? Clock : plan.status === 'COMPLETED' ? CheckCircle2 : XCircle
  const iconColor = plan.status === 'ACTIVE' ? '#6366f1' : plan.status === 'COMPLETED' ? '#10b981' : '#ef4444'

  return (
    <div className="flex items-start gap-3 p-4 rounded-xl"
      style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
        style={{ background: `${iconColor}15` }}>
        <Icon className="w-4 h-4" style={{ color: iconColor }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="text-sm font-semibold text-foreground">{plan.plan_name}</span>
          <StatusBadge status={plan.status} />
          {plan.debt_deducted > 0 && (
            <span className="text-xs text-amber-400 font-medium">
              {t('debtNote', { count: plan.debt_deducted })}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
          <span>{plan.total_sessions} séances</span>
          <span>{used >= 0 ? `${used} utilisées` : `${plan.total_sessions} utilisées`}</span>
          {isDebt ? (
            <span className="text-red-400 font-medium">Dette : {-plan.remaining_sessions} séance(s)</span>
          ) : (
            <span>{plan.remaining_sessions} restantes</span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-fg-3 mt-1">
          <span>{t('since', { date: new Date(plan.start_date).toLocaleDateString('fr-DZ') })}</span>
          {plan.completed_at && (
            <span>→ {new Date(plan.completed_at).toLocaleDateString('fr-DZ')}</span>
          )}
          <span className="text-foreground font-medium">{Number(plan.plan_price).toLocaleString()} {tCommon('currency')}</span>
        </div>
      </div>
    </div>
  )
}

export default function StudentPlansPage() {
  const t = useTranslations('student.plans')
  const tCommon = useTranslations('common')

  const [plans, setPlans] = useState<StudentPlan[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    studentsApi.myProfile()
      .then(p => setPlans(p.plans ?? []))
      .catch(() => toast.error(tCommon('loadFailed')))
      .finally(() => setLoading(false))
  }, [tCommon])

  // Group by class_name, ordered by most-recent plan
  const grouped = plans.reduce<Record<string, StudentPlan[]>>((acc, plan) => {
    const key = plan.class_name
    if (!acc[key]) acc[key] = []
    acc[key].push(plan)
    return acc
  }, {})

  const classNames = Object.keys(grouped).sort((a, b) => {
    const aActive = grouped[a].some(p => p.status === 'ACTIVE')
    const bActive = grouped[b].some(p => p.status === 'ACTIVE')
    if (aActive && !bActive) return -1
    if (!aActive && bActive) return 1
    return 0
  })

  const totalDebt = plans.filter(p => p.remaining_sessions < 0 && p.status === 'ACTIVE')
    .reduce((s, p) => s + (-p.remaining_sessions), 0)

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('subtitle')} icon={BookMarked} />

      {totalDebt > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-300">{t('debtWarning', { count: totalDebt })}</p>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <Card key={i} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
              <CardContent className="p-5 space-y-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : classNames.length === 0 ? (
        <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
          <CardContent className="py-12 text-center">
            <BookMarked className="w-8 h-8 mx-auto mb-2 text-fg-4" />
            <p className="text-sm text-fg-3">{t('noHistory')}</p>
          </CardContent>
        </Card>
      ) : (
        classNames.map(className => {
          const classPlans = grouped[className].sort(
            (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
          )
          const hasActive = classPlans.some(p => p.status === 'ACTIVE')
          return (
            <Card key={className} className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-semibold text-foreground">{className}</CardTitle>
                  {hasActive && (
                    <Badge className="text-xs" style={{ background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.2)' }}>
                      {tCommon('active')}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {classPlans.map(plan => (
                    <PlanCard key={plan.id} plan={plan} />
                  ))}
                </div>
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
