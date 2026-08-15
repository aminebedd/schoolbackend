import api from './api'

// ── Types ────────────────────────────────────────────────────────────────────

export interface Teacher {
  id: number
  user_id: number
  email: string
  first_name: string
  last_name: string
  full_name: string
  phone: string
  speciality: string
  created_at: string
}

export interface Plan {
  id: number
  name: string
  sessions: number
  price: string
  created_at: string
}

export interface StudentPlan {
  id: number
  class_id: number
  class_name: string
  plan: number
  plan_name: string
  plan_sessions: number
  plan_price: string
  remaining_sessions: number
  total_sessions: number
  debt_deducted: number
  status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED'
  start_date: string
  completed_at: string | null
  created_at: string
}

export interface SubscriptionHistory {
  history: StudentPlan[]
  summary: {
    total_paid: number
    total_purchased: number
    total_used: number
    total_debt: number
  }
}

export interface EnrolledClass {
  id: number
  name: string
  level: string
  speciality_id: number | null
}

export interface Student {
  id: number
  user_id: number | null
  email: string | null
  has_account: boolean
  first_name: string
  last_name: string
  full_name: string
  student_phone: string
  parent_phone: string
  optional_phone: string
  level: string
  level_display: string
  is_active: boolean
  active_plan: StudentPlan | null
  plans: StudentPlan[]
  enrolled_classes: EnrolledClass[]
  created_at: string
}

export interface DashboardStats {
  total_teachers: number
  total_active_students: number
  total_expired_students: number
  total_plans: number
}

// Payload for assign-plan / renew-plan
export interface PlanWritePayload {
  class_id: number
  plan_id: number
}

// One plan row per class, used during student creation
export interface PlanInput {
  class_id: number
  plan_id: number
}

export interface ExpiredPlanGroup {
  student_id: number
  student_name: string
  student_email: string
  plans: StudentPlan[]
}

// ── Teachers ─────────────────────────────────────────────────────────────────

export const teachersApi = {
  list: (q?: string) =>
    api.get<Teacher[]>('/api/teachers/', { params: q ? { q } : {} }).then(r => r.data),
  create: (data: Partial<Teacher> & { email: string }) =>
    api.post<Teacher & { _password: string }>('/api/teachers/', data).then(r => r.data),
  update: (id: number, data: Partial<Teacher & { email: string }>) =>
    api.patch<Teacher>(`/api/teachers/${id}/`, data).then(r => r.data),
  delete: (id: number) =>
    api.delete(`/api/teachers/${id}/`),
}

// ── Students ─────────────────────────────────────────────────────────────────

export const studentsApi = {
  listActive: (q?: string) =>
    api.get<Student[]>('/api/students/', { params: q ? { q } : {} }).then(r => r.data),
  listExpired: () =>
    api.get<Student[]>('/api/students/expired/').then(r => r.data),
  get: (id: number) =>
    api.get<Student>(`/api/students/${id}/`).then(r => r.data),
  create: (data: Record<string, unknown>) =>
    api.post<Student & { _password: string; invoice?: Invoice }>('/api/students/', data).then(r => r.data),
  update: (id: number, data: Partial<Student & { email: string }>) =>
    api.patch<Student>(`/api/students/${id}/`, data).then(r => r.data),
  delete: (id: number) =>
    api.delete(`/api/students/${id}/`),
  plans: (studentId: number) =>
    api.get<StudentPlan[]>(`/api/students/${studentId}/plans/`).then(r => r.data),
  expiredPlans: () =>
    api.get<ExpiredPlanGroup[]>('/api/students/expired-plans/').then(r => r.data),
  assignPlan: (studentId: number, data: PlanWritePayload) =>
    api.post<StudentPlan>(`/api/students/${studentId}/assign-plan/`, data).then(r => r.data),
  renewPlan: (studentId: number, data: PlanWritePayload) =>
    api.post<StudentPlan>(`/api/students/${studentId}/renew-plan/`, data).then(r => r.data),
  assignPlans: (studentId: number, items: BatchPlanItem[]) =>
    api.post<BatchAssignResult>(`/api/students/${studentId}/assign-plans/`, items).then(r => r.data),
  renewPlans: (studentId: number, items: BatchPlanItem[]) =>
    api.post<BatchAssignResult>(`/api/students/${studentId}/renew-plans/`, items).then(r => r.data),
  createAccount: (id: number, data: { email: string; password?: string }) =>
    api.post<Student & { _password: string }>(`/api/students/${id}/create-account/`, data).then(r => r.data),
  myProfile: () =>
    api.get<Student>('/api/students/my-profile/').then(r => r.data),
  subscriptionHistory: (studentId: number) =>
    api.get<SubscriptionHistory>(`/api/students/${studentId}/subscription-history/`).then(r => r.data),
  studentInvoices: (studentId: number) =>
    api.get<Invoice[]>(`/api/students/${studentId}/invoices/`).then(r => r.data),
}

// ── Plans ─────────────────────────────────────────────────────────────────────

export const plansApi = {
  list: () =>
    api.get<Plan[]>('/api/plans/').then(r => r.data),
  create: (data: Partial<Plan>) =>
    api.post<Plan>('/api/plans/', data).then(r => r.data),
  update: (id: number, data: Partial<Plan>) =>
    api.patch<Plan>(`/api/plans/${id}/`, data).then(r => r.data),
  delete: (id: number) =>
    api.delete(`/api/plans/${id}/`),
}

// ── Stats ─────────────────────────────────────────────────────────────────────

export const statsApi = {
  get: () =>
    api.get<DashboardStats>('/api/dashboard/stats/').then(r => r.data),
}

// ── Finance (super-admin only) ─────────────────────────────────────────────────

// ── Invoice types ────────────────────────────────────────────────────────────

export interface InvoiceLine {
  id: number
  class_ref: number
  class_name: string
  class_level: string
  plan: number
  plan_name: string
  sessions: number
  debt_deducted: number
  net_sessions: number
  unit_price: string
  total_price: string
}

export interface Invoice {
  id: number
  invoice_number: string
  student: number
  student_name: string
  student_level: string
  student_phone: string
  invoice_type: 'NEW' | 'RENEWAL'
  status: 'PAID' | 'PENDING'
  subtotal: string
  debt_deducted_total: string
  total_amount: string
  created_by: number
  created_by_name: string
  created_at: string
  notes: string
  lines: InvoiceLine[]
  lines_count: number
}

export interface BatchPlanItem {
  class_id: number
  plan_id: number
}

export interface BatchAssignResult {
  student_plans: StudentPlan[]
  invoice: Invoice
}

export interface FinanceStats {
  total_revenue: string
  monthly_revenue: string
  quarterly_revenue: string
  total_invoices_this_month: number
  avg_invoice_value: string
  total_subscriptions: number
  active_subscriptions: number
  renewal_count: number
  new_count: number
  revenue_by_type: { type: string; label: string; revenue: string }[]
  revenue_by_speciality: { speciality: string; revenue: string }[]
  revenue_by_level: { level: string; revenue: string }[]
  revenue_by_plan: { plan_name: string; sessions: number; revenue: string; count: number }[]
  revenue_trend: { month: string; revenue: string | number }[]
  top_teachers: { teacher_name: string; speciality: string; student_count: number; revenue: string }[]
  recent_transactions: {
    student_name: string; class_name: string; plan_name: string
    plan_sessions: number; price: string; date_assigned: string; status: string
  }[]
  recent_invoices: {
    id: number; invoice_number: string; student_name: string; invoice_type: string
    subjects: string; lines_count: number; total_amount: string; created_at: string
  }[]
}

export const financeApi = {
  stats: () =>
    api.get<FinanceStats>('/api/admin/finance/stats/').then(r => r.data),
}

// ── Invoices ──────────────────────────────────────────────────────────────────

export const invoiceApi = {
  list: (params?: { q?: string; type?: string; month?: string; student_id?: number }) =>
    api.get<Invoice[]>('/api/invoices/', { params }).then(r => r.data),
  get: (id: number) =>
    api.get<Invoice>(`/api/invoices/${id}/`).then(r => r.data),
  downloadPdf: async (id: number, invoiceNumber: string) => {
    const resp = await api.get(`/api/invoices/${id}/pdf/`, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([resp.data], { type: 'application/pdf' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `facture-${invoiceNumber}.pdf`
    a.click()
    URL.revokeObjectURL(url)
  },
  openPdf: async (id: number) => {
    const resp = await api.get(`/api/invoices/${id}/pdf/`, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([resp.data], { type: 'application/pdf' }))
    const win = window.open(url, '_blank')
    if (!win) {
      const a = document.createElement('a')
      a.href = url
      a.download = `facture-${id}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  },
}
