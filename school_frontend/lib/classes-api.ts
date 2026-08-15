import api from './api'

// Algerian week: Sunday–Thursday (Django day_of_week: 6,0,1,2,3)
export const ALG_DAYS = [6, 0, 1, 2, 3]
export const ALG_DAY_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi']
export const ALG_DAY_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu']

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const CLASS_COLORS = [
  '#6366f1', '#10b981', '#f59e0b', '#06b6d4',
  '#ec4899', '#8b5cf6', '#14b8a6', '#f97316',
]

export interface ScheduleSlot {
  id: number
  class_ref: number
  day_of_week: number
  day_name: string
  start_time: string  // "HH:MM:SS"
  end_time: string
  room: string
}

export interface StudentBrief {
  id: number
  full_name: string
  level: string
  level_display: string
  student_phone: string
}

export interface ClassItem {
  id: number
  name: string
  level: string
  level_display: string
  speciality_id: number | null
  speciality_name: string | null
  teacher_id: number | null
  teacher_name: string | null
  student_count: number
  color: string
  schedules: ScheduleSlot[]
  created_at: string
  students?: StudentBrief[]
  teacher_detail?: Record<string, unknown>
}

export interface TodaySession {
  id: number
  class_id: number
  class_name: string
  class_color: string
  level: string
  level_display: string
  teacher_name: string | null
  student_count: number
  day_of_week: number
  day_name: string
  start_time: string
  end_time: string
  room: string
  is_cancelled: boolean
  expired_plan_count: number
  plan_expired: boolean
  remaining_sessions: number | null
}

export interface AttendanceStudentsResponse {
  students: StudentBrief[]
  hidden_count: number
}

export interface TimetableSlot {
  id: number
  class_id: number
  class_ref: number
  class_name: string
  class_color: string
  level: string
  level_display: string
  teacher_name: string | null
  day_of_week: number
  day_name: string
  start_time: string
  end_time: string
  room: string
}

export interface ClassWritePayload {
  name: string
  level: string
  speciality_id?: number | null
  teacher_id?: number | null
  student_ids?: number[]
  color?: string
}

export interface ScheduleWritePayload {
  day_of_week: number
  start_time: string
  end_time: string
  room?: string
}

export interface TimetableWritePayload {
  class_ref: number
  day_of_week: number
  start_time: string
  end_time: string
  room?: string
}

export const classesApi = {
  list: () =>
    api.get<ClassItem[]>('/api/classes/').then(r => r.data),
  get: (id: number) =>
    api.get<ClassItem>(`/api/classes/${id}/`).then(r => r.data),
  create: (data: ClassWritePayload) =>
    api.post<ClassItem>('/api/classes/', data).then(r => r.data),
  update: (id: number, data: Partial<ClassWritePayload>) =>
    api.patch<ClassItem>(`/api/classes/${id}/`, data).then(r => r.data),
  delete: (id: number) =>
    api.delete(`/api/classes/${id}/`),
  addStudents: (classId: number, studentIds: number[]) =>
    api.post<ClassItem>(`/api/classes/${classId}/add-students/`, { student_ids: studentIds }).then(r => r.data),
  removeStudent: (classId: number, studentId: number) =>
    api.post<ClassItem>(`/api/classes/${classId}/remove-student/`, { student_id: studentId }).then(r => r.data),
  today: () =>
    api.get<TodaySession[]>('/api/classes/today/').then(r => r.data),
  myClasses: () =>
    api.get<ClassItem[]>('/api/classes/my-classes/').then(r => r.data),
  studentsForAttendance: (id: number) =>
    api.get<AttendanceStudentsResponse>(`/api/classes/${id}/students-for-attendance/`).then(r => r.data),
  mySchedule: () =>
    api.get<TodaySession[]>('/api/students/my-schedule/').then(r => r.data),
}

export const scheduleApi = {
  list: (classId: number) =>
    api.get<ScheduleSlot[]>(`/api/classes/${classId}/schedule/`).then(r => r.data),
  create: (classId: number, data: ScheduleWritePayload) =>
    api.post<ScheduleSlot>(`/api/classes/${classId}/schedule/`, data).then(r => r.data),
  update: (id: number, data: ScheduleWritePayload) =>
    api.put<ScheduleSlot>(`/api/schedule/${id}/`, data).then(r => r.data),
  delete: (id: number) =>
    api.delete(`/api/schedule/${id}/`),
  cancel: (scheduleId: number, date: string, reason?: string) =>
    api.post<{ detail: string }>(`/api/schedule/${scheduleId}/cancel/`, { date, reason }).then(r => r.data),
}

export const timetableApi = {
  list: () =>
    api.get<TimetableSlot[]>('/api/timetable/').then(r => r.data),
  create: (data: TimetableWritePayload) =>
    api.post<TimetableSlot>('/api/timetable/', data).then(r => r.data),
  update: (id: number, data: TimetableWritePayload) =>
    api.put<TimetableSlot>(`/api/timetable/${id}/`, data).then(r => r.data),
  delete: (id: number) =>
    api.delete(`/api/timetable/${id}/`),
}

// Format "HH:MM:SS" → "HH:MM"
export const fmtTime = (t: string) => t.slice(0, 5)
