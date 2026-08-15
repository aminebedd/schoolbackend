import api from './api'

export type NotificationType = 'PLAN_EXPIRED' | 'SESSION_CANCELLED' | 'PLAN_RENEWED' | 'GENERAL'

export interface Notification {
  id: number
  type: NotificationType
  title: string
  message: string
  is_read: boolean
  created_at: string
}

export interface NotificationPage {
  count: number
  has_more: boolean
  results: Notification[]
}

export const notificationsApi = {
  list: (page = 1) =>
    api.get<NotificationPage>('/api/notifications/', { params: { page } }).then(r => r.data),

  unreadCount: () =>
    api.get<{ count: number }>('/api/notifications/unread-count/').then(r => r.data.count),

  markRead: (id: number) =>
    api.patch<Notification>(`/api/notifications/${id}/read/`).then(r => r.data),

  markAllRead: () =>
    api.patch('/api/notifications/read-all/').then(r => r.data),
}

export const NOTIF_CONFIG: Record<NotificationType, { icon: string; color: string; bg: string }> = {
  PLAN_EXPIRED:      { icon: '⚠️', color: '#ef4444', bg: 'rgba(239,68,68,0.12)'   },
  SESSION_CANCELLED: { icon: '🚫', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)'  },
  PLAN_RENEWED:      { icon: '✅', color: '#10b981', bg: 'rgba(16,185,129,0.12)'  },
  GENERAL:           { icon: '🔔', color: '#6366f1', bg: 'rgba(99,102,241,0.12)'  },
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}
