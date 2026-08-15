'use client'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { plansApi, type Plan } from '@/lib/people-api'
import type { PlanWritePayload } from '@/lib/people-api'

export interface PlanFieldsValue {
  plan_id: number | null
}

export const EMPTY_PLAN_FIELDS: PlanFieldsValue = { plan_id: null }

export function isPlanFieldsComplete(value: PlanFieldsValue): boolean {
  return value.plan_id != null
}

export function planFieldsToPayload(value: PlanFieldsValue, classId: number): PlanWritePayload | null {
  if (!isPlanFieldsComplete(value)) return null
  return { class_id: classId, plan_id: value.plan_id as number }
}

export function PlanFieldsForm({ value, onChange }: {
  value: PlanFieldsValue
  onChange: (v: PlanFieldsValue) => void
}) {
  const t = useTranslations('components.planFieldsForm')
  const tCommon = useTranslations('common')
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    plansApi.list().then(setPlans).catch(() => {}).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs text-fg-1">{t('planLabel')} *</Label>
        {loading ? (
          <div className="h-9 rounded-lg animate-pulse" style={{ background: 'var(--tint-04)' }} />
        ) : plans.length === 0 ? (
          <p className="text-xs text-amber-400">{t('noPlansAvailable')}</p>
        ) : (
          <Select
            value={value.plan_id != null ? String(value.plan_id) : undefined}
            onValueChange={v => onChange({ plan_id: v ? parseInt(v, 10) : null })}
          >
            <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground">
              <SelectValue placeholder={t('selectPlanPlaceholder')} />
            </SelectTrigger>
            <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
              {plans.map(p => (
                <SelectItem key={p.id} value={String(p.id)} className="text-fg-1 focus:bg-indigo-500/20">
                  {p.name} — {p.sessions} {t('sessions')} — {Number(p.price).toLocaleString()} {tCommon('currency')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  )
}
