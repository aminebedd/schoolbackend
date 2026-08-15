'use client'
import { useEffect, useState } from 'react'
import { BarChart3, TrendingDown } from 'lucide-react'
import { useTranslations, useLocale } from 'next-intl'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { attendanceApi, type AttendanceStats } from '@/lib/attendance-api'

export function AttendanceStatsWidget() {
  const t = useTranslations('admin.dashboard')
  const locale = useLocale()
  const [stats, setStats] = useState<AttendanceStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    attendanceApi.stats()
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="h-64 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }} />
        <div className="h-64 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }} />
      </div>
    )
  }

  if (!stats) return null

  const monthLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-DZ', {
    month: 'long', year: 'numeric', numberingSystem: 'latn',
  }).format(new Date(stats.month + '-01'))

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Class attendance rates */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold text-foreground">{t('attendanceRateByClass')}</CardTitle>
            <BarChart3 className="w-4 h-4 text-fg-3" />
          </div>
          <p className="text-xs text-fg-3">{monthLabel}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {stats.class_stats.length === 0 ? (
            <p className="text-sm text-fg-4">{t('noAttendanceDataMonth')}</p>
          ) : (
            stats.class_stats
              .filter(c => c.total > 0)
              .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0))
              .map(cls => (
                <div key={cls.class_id}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cls.class_color }} />
                      <span className="text-xs font-medium text-fg-1 truncate max-w-[140px]">{cls.class_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-fg-3">{t('sessionsCountBadge', { count: cls.total })}</span>
                      <span className="text-xs font-bold"
                        style={{ color: cls.rate === null ? 'var(--fg-3)' : cls.rate >= 80 ? '#10b981' : cls.rate >= 60 ? '#f59e0b' : '#ef4444' }}>
                        {cls.rate !== null ? `${cls.rate}%` : t('notAvailable')}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--tint-06)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${cls.rate ?? 0}%`,
                        background: cls.rate === null
                          ? 'var(--fg-3)'
                          : cls.rate >= 80
                          ? '#10b981'
                          : cls.rate >= 60
                          ? '#f59e0b'
                          : '#ef4444',
                      }}
                    />
                  </div>
                </div>
              ))
          )}
        </CardContent>
      </Card>

      {/* Top absentees */}
      <Card className="border-0" style={{ background: 'var(--tint-04)', border: '1px solid var(--tint-07)' }}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold text-foreground">{t('topAbsentees')}</CardTitle>
            <TrendingDown className="w-4 h-4 text-red-400" />
          </div>
          <p className="text-xs text-fg-3">{t('mostAbsentStudents', { month: monthLabel })}</p>
        </CardHeader>
        <CardContent className="space-y-0">
          {stats.top_absentees.length === 0 ? (
            <p className="text-sm text-fg-4">{t('noAbsenceDataMonth')}</p>
          ) : (
            stats.top_absentees.map((s, i) => (
              <div key={s.student_id} className="flex items-center gap-3 py-2.5 border-b last:border-b-0"
                style={{ borderColor: 'var(--tint-05)' }}>
                <span className="text-xs font-bold w-5 text-fg-4">#{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.full_name}</p>
                  <p className="text-xs text-fg-3">{s.level_display}</p>
                </div>
                <div className="text-end flex-shrink-0">
                  <Badge className="text-xs"
                    style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.25)' }}>
                    {t('absentCount', { count: s.absence_count })}
                  </Badge>
                  <p className="text-xs text-fg-3 mt-0.5">{t('rateLabel', { rate: s.rate })}</p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
