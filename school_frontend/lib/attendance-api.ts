import api from './api'

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE'

export interface AttendanceRecord {
  id: number
  class_ref: number
  class_name: string
  class_color: string
  level_display: string
  date: string
  student: number
  student_name: string
  student_level: string
  status: AttendanceStatus
  marked_by: number | null
  marked_by_name: string | null
  created_at: string
}

export interface MarkRecord {
  student_id: number
  status: AttendanceStatus
}

export interface ClassStat {
  class_id: number
  class_name: string
  class_color: string
  level_display: string
  total: number
  present: number
  absent: number
  late: number
  rate: number | null
}

export interface TopAbsentee {
  student_id: number
  full_name: string
  level_display: string
  absence_count: number
  total: number
  rate: number
}

export interface AttendanceStats {
  month: string
  class_stats: ClassStat[]
  top_absentees: TopAbsentee[]
}

export interface UnmarkedClass {
  class_id: number
  class_name: string
  class_color: string
  level_display: string
  teacher_name: string | null
}

export interface ListParams {
  class_id?: number
  date?: string
  date_from?: string
  date_to?: string
  student_id?: number
}

export const attendanceApi = {
  mark: (classId: number, date: string, records: MarkRecord[]) =>
    api.post<{ created: number; updated: number }>('/api/attendance/mark/', {
      class_id: classId,
      date,
      records,
    }).then(r => r.data),

  list: (params?: ListParams) =>
    api.get<AttendanceRecord[]>('/api/attendance/', { params }).then(r => r.data),

  update: (id: number, newStatus: AttendanceStatus) =>
    api.patch<AttendanceRecord>(`/api/attendance/${id}/`, { status: newStatus }).then(r => r.data),

  myAttendance: (month?: string) =>
    api.get<AttendanceRecord[]>('/api/attendance/my-attendance/', {
      params: month ? { month } : {},
    }).then(r => r.data),

  stats: (month?: string) =>
    api.get<AttendanceStats>('/api/attendance/stats/', {
      params: month ? { month } : {},
    }).then(r => r.data),

  unmarkedToday: () =>
    api.get<UnmarkedClass[]>('/api/attendance/unmarked-today/').then(r => r.data),
}

export const STATUS_CONFIG = {
  PRESENT: { label: 'Present', color: '#10b981', bg: 'rgba(16,185,129,0.15)', dot: '#10b981' },
  ABSENT:  { label: 'Absent',  color: '#ef4444', bg: 'rgba(239,68,68,0.15)',  dot: '#ef4444' },
  LATE:    { label: 'Late',    color: '#f59e0b', bg: 'rgba(245,158,11,0.15)', dot: '#f59e0b' },
} as const
