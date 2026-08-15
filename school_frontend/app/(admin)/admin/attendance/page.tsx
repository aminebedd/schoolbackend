'use client'
import { useEffect, useState, useCallback } from 'react'
import { ClipboardList, Download, Search, Filter, Pencil, CheckCircle2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslations } from 'next-intl'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { classesApi, type ClassItem } from '@/lib/classes-api'
import {
  attendanceApi, STATUS_CONFIG,
  type AttendanceRecord, type AttendanceStatus,
} from '@/lib/attendance-api'

const STATUSES: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE']

function exportCsv(records: AttendanceRecord[], headers: string[]) {
  const rows = records.map(r => [
    r.date, r.class_name, r.level_display,
    r.student_name, r.student_level, r.status, r.marked_by_name ?? '',
  ])
  const csv = [headers, ...rows]
    .map(row => row.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `attendance_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function AdminAttendancePage() {
  const t = useTranslations('admin.attendance')
  const tc = useTranslations('common')
  const STATUS_LABELS: Record<AttendanceStatus, string> = {
    PRESENT: t('statusPresent'),
    ABSENT: t('statusAbsent'),
    LATE: t('statusLate'),
  }
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState({
    class_id: '',
    date_from: '',
    date_to: '',
  })
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)

  useEffect(() => {
    classesApi.list().then(setClasses).catch(() => {})
  }, [])

  const loadRecords = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string | number> = {}
      if (filters.class_id) params.class_id = parseInt(filters.class_id)
      if (filters.date_from) params.date_from = filters.date_from
      if (filters.date_to) params.date_to = filters.date_to
      const data = await attendanceApi.list(params as Parameters<typeof attendanceApi.list>[0])
      setRecords(data)
    } catch {
      toast.error(tc('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [filters, tc])

  useEffect(() => { loadRecords() }, [loadRecords])

  const handleStatusChange = async (id: number, newStatus: AttendanceStatus) => {
    setEditingId(id)
    try {
      const updated = await attendanceApi.update(id, newStatus)
      setRecords(prev => prev.map(r => r.id === id ? updated : r))
      toast.success(t('toastUpdated'))
    } catch {
      toast.error(tc('saveFailed'))
    } finally {
      setEditingId(null)
    }
  }

  const filtered = records.filter(r =>
    !search || r.student_name.toLowerCase().includes(search.toLowerCase())
  )

  const present = filtered.filter(r => r.status === 'PRESENT').length
  const absent  = filtered.filter(r => r.status === 'ABSENT').length
  const late    = filtered.filter(r => r.status === 'LATE').length

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={ClipboardList}
        action={
          <Button
            onClick={() => filtered.length > 0 ? exportCsv(filtered, [
              t('tableDate'), t('tableClass'), t('tableLevel'), t('tableStudent'),
              t('tableStudentLevel'), t('tableStatus'), t('tableMarkedBy'),
            ]) : toast.error(tc('noData'))}
            variant="ghost"
            className="gap-2 text-fg-1 hover:text-foreground"
            style={{ border: '1px solid var(--tint-10)' }}
          >
            <Download className="w-4 h-4" /> {t('exportCsv')}
          </Button>
        }
      />

      {/* Filters */}
      <div className="rounded-xl p-4 space-y-3"
        style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
        <div className="flex items-center gap-2 text-xs font-semibold text-fg-2 uppercase tracking-wider">
          <Filter className="w-3.5 h-3.5" /> {t('filtersLabel')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-fg-2">{t('filterClass')}</Label>
            <Select value={filters.class_id} onValueChange={v => setFilters(p => ({ ...p, class_id: v ?? '' }))}>
              <SelectTrigger className="h-9 w-full bg-foreground/5 border-border text-foreground text-sm">
                <SelectValue placeholder={t('allClasses')} />
              </SelectTrigger>
              <SelectContent style={{ background: 'var(--surface-dropdown)', border: '1px solid var(--tint-10)' }}>
                <SelectItem value="" className="text-fg-1 focus:bg-indigo-500/20">{t('allClasses')}</SelectItem>
                {classes.map(c => (
                  <SelectItem key={c.id} value={String(c.id)} className="text-fg-1 focus:bg-indigo-500/20">
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-fg-2">{t('filterFrom')}</Label>
            <Input
              type="date"
              value={filters.date_from}
              onChange={e => setFilters(p => ({ ...p, date_from: e.target.value }))}
              className="h-9 bg-foreground/5 border-border text-foreground text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-fg-2">{t('filterTo')}</Label>
            <Input
              type="date"
              value={filters.date_to}
              onChange={e => setFilters(p => ({ ...p, date_to: e.target.value }))}
              className="h-9 bg-foreground/5 border-border text-foreground text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-fg-2">{t('filterSearch')}</Label>
            <div className="relative">
              <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-fg-3" />
              <Input
                placeholder={t('filterSearch')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="h-9 ps-8 bg-foreground/5 border-border text-foreground text-sm placeholder:text-fg-4"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Summary counts */}
      {filtered.length > 0 && (
        <div className="flex gap-3 flex-wrap">
          <span className="text-sm text-fg-2">{t('recordsCount', { count: filtered.length })}</span>
          {[
            { s: 'PRESENT', count: present },
            { s: 'ABSENT',  count: absent  },
            { s: 'LATE',    count: late    },
          ].map(({ s, count }) => {
            const cfg = STATUS_CONFIG[s as keyof typeof STATUS_CONFIG]
            return (
              <span key={s} className="text-xs px-2 py-1 rounded-full"
                style={{ background: cfg.bg, color: cfg.color }}>
                {count} {STATUS_LABELS[s as AttendanceStatus]}
              </span>
            )
          })}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--tint-03)', border: '1px solid var(--tint-07)' }}>
        {/* Sticky header */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--tint-04)', borderBottom: '1px solid var(--tint-07)' }}>
                <th className="text-start px-4 py-3 text-xs font-semibold text-fg-2 uppercase tracking-wider">{t('tableDate')}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-fg-2 uppercase tracking-wider">{t('tableClass')}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-fg-2 uppercase tracking-wider">{t('tableStudent')}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-fg-2 uppercase tracking-wider">{t('tableStatus')}</th>
                <th className="text-start px-4 py-3 text-xs font-semibold text-fg-2 uppercase tracking-wider hidden xl:table-cell">{t('tableMarkedBy')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--tint-04)' }}>
                    {Array.from({ length: 5 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 rounded animate-pulse" style={{ background: 'var(--tint-06)', width: j === 3 ? '80px' : '60%' }} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-fg-3">
                    {tc('noData')}
                  </td>
                </tr>
              ) : filtered.map(record => {
                const cfg = STATUS_CONFIG[record.status]
                const isEditing = editingId === record.id
                return (
                  <tr key={record.id}
                    className="hover:bg-foreground/[0.02] transition-colors"
                    style={{ borderBottom: '1px solid var(--tint-04)' }}>
                    <td className="px-4 py-3 font-mono text-xs text-fg-2">
                      <span dir="ltr">{new Date(record.date).toLocaleDateString('en-GB')}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: record.class_color }} />
                        <div>
                          <p className="text-foreground font-medium">{record.class_name}</p>
                          <p className="text-xs text-fg-3">{record.level_display}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-foreground">{record.student_name}</p>
                      <p className="text-xs text-fg-3">{record.student_level}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        {STATUSES.map(s => {
                          const c = STATUS_CONFIG[s]
                          const active = record.status === s
                          return (
                            <button
                              key={s}
                              disabled={isEditing}
                              onClick={() => !active && handleStatusChange(record.id, s)}
                              className="px-2 py-0.5 rounded text-xs font-medium transition-all"
                              style={{
                                background: active ? c.bg : 'var(--tint-04)',
                                color: active ? c.color : 'var(--fg-4)',
                                border: active ? `1px solid ${c.color}40` : '1px solid var(--tint-06)',
                                cursor: active ? 'default' : 'pointer',
                                opacity: isEditing ? 0.5 : 1,
                              }}
                            >
                              {isEditing && active ? '…' : STATUS_LABELS[s]}
                            </button>
                          )
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-fg-3 hidden xl:table-cell">
                      {record.marked_by_name ?? <span className="text-fg-4">—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
