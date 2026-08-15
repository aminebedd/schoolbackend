'use client'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { CheckCircle2, XCircle, Clock, Loader2, Users } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { classesApi, type StudentBrief } from '@/lib/classes-api'
import { attendanceApi, STATUS_CONFIG, type AttendanceRecord, type AttendanceStatus } from '@/lib/attendance-api'

interface Props {
  classId: number
  className: string
  classColor: string
  date: string          // YYYY-MM-DD
  open: boolean
  onOpenChange: (v: boolean) => void
  onSuccess?: () => void
  readonly?: boolean
  existingRecords?: AttendanceRecord[]
}

const STATUS_ORDER: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE']
const EMPTY_RECORDS: AttendanceRecord[] = []

const StatusToggle = ({
  status,
  onChange,
}: {
  status: AttendanceStatus
  onChange?: (s: AttendanceStatus) => void
}) => {
  const t = useTranslations('components.markAttendanceDialog')
  const labels: Record<AttendanceStatus, string> = {
    PRESENT: `✓ ${t('statusPresent')}`,
    ABSENT: `✗ ${t('statusAbsent')}`,
    LATE: `⏰ ${t('statusLate')}`,
  }
  return (
    <div className="flex gap-1">
      {STATUS_ORDER.map(s => {
        const cfg = STATUS_CONFIG[s]
        const active = status === s
        return (
          <button
            key={s}
            disabled={!onChange}
            onClick={() => onChange?.(s)}
            className="px-2.5 py-1 rounded-md text-xs font-medium transition-all"
            style={{
              background: active ? cfg.bg : 'var(--tint-04)',
              color: active ? cfg.color : 'var(--fg-3)',
              border: active ? `1px solid ${cfg.color}40` : '1px solid var(--tint-07)',
              cursor: onChange ? 'pointer' : 'default',
            }}
          >
            {labels[s]}
          </button>
        )
      })}
    </div>
  )
}

export function MarkAttendanceDialog({
  classId,
  className,
  classColor,
  date,
  open,
  onOpenChange,
  onSuccess,
  readonly = false,
  existingRecords = EMPTY_RECORDS,
}: Props) {
  const t = useTranslations('components.markAttendanceDialog')
  const [students, setStudents] = useState<StudentBrief[]>([])
  const [statusMap, setStatusMap] = useState<Record<number, AttendanceStatus>>({})
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    if (readonly) {
      // Build student list from existing records
      setStudents(
        existingRecords.map(r => ({
          id: r.student,
          full_name: r.student_name,
          level: '',
          level_display: r.student_level,
          student_phone: '',
        }))
      )
      const map: Record<number, AttendanceStatus> = {}
      existingRecords.forEach(r => { map[r.student] = r.status })
      setStatusMap(map)
      return
    }
    setLoading(true)
    classesApi.studentsForAttendance(classId)
      .then(({ students: studs }) => {
        setStudents(studs)
        const map: Record<number, AttendanceStatus> = {}
        studs.forEach(s => { map[s.id] = 'PRESENT' })
        setStatusMap(map)
      })
      .catch(() => toast.error(t('toastLoadFailed')))
      .finally(() => setLoading(false))
  }, [open, classId, readonly, existingRecords])

  const handleSubmit = async () => {
    if (students.length === 0) { toast.error(t('toastNoStudents')); return }
    setSubmitting(true)
    try {
      const records = students.map(s => ({ student_id: s.id, status: statusMap[s.id] ?? 'PRESENT' }))
      const result = await attendanceApi.mark(classId, date, records)
      toast.success(t('toastSaved', { count: result.created }))
      onSuccess?.()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      toast.error(msg ?? t('toastSaveFailed'))
    } finally {
      setSubmitting(false)
    }
  }

  const present = Object.values(statusMap).filter(s => s === 'PRESENT').length
  const absent  = Object.values(statusMap).filter(s => s === 'ABSENT').length
  const late    = Object.values(statusMap).filter(s => s === 'LATE').length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-xl max-h-[85vh] flex flex-col"
        style={{ background: 'var(--surface-dialog)', border: '1px solid var(--tint-10)' }}
      >
        <DialogHeader className="flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: classColor }} />
            <DialogTitle className="text-foreground">{className}</DialogTitle>
          </div>
          <DialogDescription className="text-fg-2">
            {readonly ? t('recordFor') : t('markFor')} <span dir="ltr">{date}</span>
          </DialogDescription>
        </DialogHeader>

        {/* Summary bar */}
        {students.length > 0 && (
          <div className="flex gap-3 flex-shrink-0">
            {[
              { label: t('statusPresent'), count: present, color: '#10b981' },
              { label: t('statusAbsent'),  count: absent,  color: '#ef4444' },
              { label: t('statusLate'),    count: late,     color: '#f59e0b' },
            ].map(({ label, count, color }) => (
              <div key={label} className="flex-1 rounded-lg py-2 text-center"
                style={{ background: `${color}15`, border: `1px solid ${color}25` }}>
                <p className="text-lg font-bold" style={{ color }}>{count}</p>
                <p className="text-xs text-fg-3">{label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Student list */}
        <div className="flex-1 overflow-y-auto -mx-1 px-1 min-h-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
            </div>
          ) : students.length === 0 ? (
            <div className="text-center py-10">
              <Users className="w-8 h-8 mx-auto mb-2 text-fg-4" />
              <p className="text-fg-3 text-sm">{t('noStudentsEnrolled')}</p>
            </div>
          ) : (
            <div className="space-y-1">
              {students.map(student => (
                <div key={student.id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg"
                  style={{ background: 'var(--tint-03)' }}>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold text-foreground"
                    style={{ background: classColor + '50' }}>
                    {student.full_name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{student.full_name}</p>
                    <p className="text-xs text-fg-3">{student.level_display}</p>
                  </div>
                  <StatusToggle
                    status={statusMap[student.id] ?? 'PRESENT'}
                    onChange={readonly ? undefined : s => setStatusMap(p => ({ ...p, [student.id]: s }))}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {!readonly && (
          <DialogFooter className="flex-shrink-0">
            <Button variant="ghost" onClick={() => onOpenChange(false)} className="text-fg-1">
              {t('cancel')}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || loading || students.length === 0}
              className="text-foreground gap-2"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {submitting ? t('saving') : t('saveAttendance')}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
