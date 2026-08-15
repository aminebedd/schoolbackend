'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Bell } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslations } from 'next-intl'
import { notificationsApi, NOTIF_CONFIG, timeAgo, type Notification } from '@/lib/notifications-api'

const POLL_INTERVAL = 30_000

function notifPagePath(pathname: string) {
  if (pathname.startsWith('/admin')) return '/admin/notifications'
  if (pathname.startsWith('/teacher')) return '/teacher/notifications'
  return '/student/notifications'
}

export function NotificationBell() {
  const pathname = usePathname()
  const router = useRouter()
  const t = useTranslations('notifications')
  const tCommon = useTranslations('common')
  const [count, setCount] = useState(0)
  const [prevCount, setPrevCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [notifs, setNotifs] = useState<Notification[]>([])
  const [loadingNotifs, setLoadingNotifs] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const fetchCount = useCallback(async () => {
    try {
      const n = await notificationsApi.unreadCount()
      setCount(prev => {
        if (n > prev && prev > 0) {
          toast(t('newNotificationToast'), { icon: '🔔' })
        }
        setPrevCount(prev)
        return n
      })
    } catch {}
  }, [t])

  useEffect(() => {
    fetchCount()
    const id = setInterval(fetchCount, POLL_INTERVAL)
    return () => clearInterval(id)
  }, [fetchCount])

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleOpen = async () => {
    const next = !open
    setOpen(next)
    if (next) {
      setLoadingNotifs(true)
      try {
        const data = await notificationsApi.list(1)
        setNotifs(data.results.slice(0, 5))
      } catch {}
      finally { setLoadingNotifs(false) }
    }
  }

  const handleMarkRead = async (id: number) => {
    try {
      await notificationsApi.markRead(id)
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
      setCount(prev => Math.max(0, prev - 1))
    } catch {}
  }

  const handleMarkAll = async () => {
    try {
      await notificationsApi.markAllRead()
      setNotifs(prev => prev.map(n => ({ ...n, is_read: true })))
      setCount(0)
    } catch { toast.error(t('markAllFailed')) }
  }

  const notifPath = notifPagePath(pathname)

  return (
    <div ref={ref} className="relative">
      <button
        onClick={handleOpen}
        className="relative w-9 h-9 rounded-lg flex items-center justify-center transition-colors"
        style={{
          background: open ? 'rgba(99,102,241,0.2)' : 'var(--tint-05)',
          border: '1px solid var(--tint-08)',
        }}
        aria-label={t('title')}
      >
        <Bell className="w-4 h-4 text-fg-1" />
        {count > 0 && (
          <span
            className="absolute -top-1 -end-1 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-foreground animate-pulse"
            style={{ background: '#ef4444', minWidth: count > 9 ? '1.25rem' : '1rem' }}
          >
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute end-0 top-11 w-80 rounded-xl shadow-2xl z-50 overflow-hidden"
          style={{
            background: 'var(--surface-dialog)',
            border: '1px solid var(--tint-10)',
            boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3"
            style={{ borderBottom: '1px solid var(--tint-07)' }}>
            <span className="text-sm font-semibold text-foreground">{t('title')}</span>
            <div className="flex items-center gap-2">
              {count > 0 && (
                <button onClick={handleMarkAll}
                  className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
                  {t('markAllRead')}
                </button>
              )}
              <button
                onClick={() => { setOpen(false); router.push(notifPath) }}
                className="text-xs text-fg-2 hover:text-fg-1 transition-colors"
              >
                {tCommon('viewAll')}
              </button>
            </div>
          </div>

          {/* Notification list */}
          <div className="max-h-72 overflow-y-auto">
            {loadingNotifs ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-lg animate-pulse" style={{ background: 'var(--tint-05)' }} />
                ))}
              </div>
            ) : notifs.length === 0 ? (
              <div className="py-8 text-center">
                <Bell className="w-8 h-8 mx-auto mb-2 text-fg-4" />
                <p className="text-sm text-fg-3">{t('noNotificationsTitle')}</p>
              </div>
            ) : (
              notifs.map(n => {
                const cfg = NOTIF_CONFIG[n.type]
                return (
                  <button
                    key={n.id}
                    onClick={() => handleMarkRead(n.id)}
                    className="w-full flex items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-foreground/[0.04]"
                    style={{ borderBottom: '1px solid var(--tint-05)' }}
                  >
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 text-base mt-0.5"
                      style={{ background: cfg.bg }}>
                      {cfg.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <p className={`text-xs font-semibold truncate ${n.is_read ? 'text-fg-2' : 'text-foreground'}`}>
                          {n.title}
                        </p>
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full flex-shrink-0 mt-0.5" style={{ background: cfg.color }} />
                        )}
                      </div>
                      <p className="text-xs text-fg-3 mt-0.5 line-clamp-2 leading-relaxed">{n.message}</p>
                      <p className="text-[10px] text-fg-4 mt-1">{timeAgo(n.created_at)}</p>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5" style={{ borderTop: '1px solid var(--tint-07)' }}>
            <button
              onClick={() => { setOpen(false); router.push(notifPath) }}
              className="w-full text-xs text-center text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              {tCommon('viewAllNotifications')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
