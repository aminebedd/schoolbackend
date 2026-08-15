'use client'
import { useEffect, useState, useCallback } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslations } from 'next-intl'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { notificationsApi, NOTIF_CONFIG, timeAgo, type Notification } from '@/lib/notifications-api'

export function NotificationsPageContent() {
  const t = useTranslations('notifications')
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [total, setTotal] = useState(0)
  const [markingAll, setMarkingAll] = useState(false)

  const load = useCallback(async (p: number, replace = false) => {
    setLoading(true)
    try {
      const data = await notificationsApi.list(p)
      setTotal(data.count)
      setHasMore(data.has_more)
      setNotifications(prev => replace ? data.results : [...prev, ...data.results])
    } catch {
      toast.error(t('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => { load(1, true) }, [load])

  const handleMarkRead = async (id: number) => {
    try {
      await notificationsApi.markRead(id)
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
    } catch {}
  }

  const handleMarkAll = async () => {
    setMarkingAll(true)
    try {
      await notificationsApi.markAllRead()
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
      toast.success(t('markAllSuccess'))
    } catch {
      toast.error(t('markAllFailed'))
    } finally {
      setMarkingAll(false)
    }
  }

  const loadMore = () => {
    const next = page + 1
    setPage(next)
    load(next, false)
  }

  const unreadCount = notifications.filter(n => !n.is_read).length

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('totalUnread', { total, unread: unreadCount })}
        icon={Bell}
        action={
          unreadCount > 0 ? (
            <Button
              variant="ghost"
              disabled={markingAll}
              onClick={handleMarkAll}
              className="gap-2 text-fg-1 hover:text-foreground"
              style={{ border: '1px solid var(--tint-10)' }}
            >
              <CheckCheck className="w-4 h-4" />
              {markingAll ? t('marking') : t('markAllRead')}
            </Button>
          ) : undefined
        }
      />

      <div className="space-y-2">
        {loading && notifications.length === 0 ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 rounded-xl animate-pulse" style={{ background: 'var(--tint-04)' }} />
          ))
        ) : notifications.length === 0 ? (
          <div className="text-center py-20">
            <Bell className="w-12 h-12 mx-auto mb-3 text-fg-4" />
            <p className="text-fg-2 text-lg font-medium">{t('noNotificationsTitle')}</p>
            <p className="text-fg-4 text-sm mt-1">{t('noNotificationsDescription')}</p>
          </div>
        ) : (
          notifications.map(n => {
            const cfg = NOTIF_CONFIG[n.type]
            return (
              <button
                key={n.id}
                onClick={() => !n.is_read && handleMarkRead(n.id)}
                className={`w-full flex items-start gap-4 px-5 py-4 rounded-xl text-start transition-all ${
                  !n.is_read ? 'cursor-pointer hover:scale-[1.005]' : 'cursor-default'
                }`}
                style={{
                  background: n.is_read
                    ? 'var(--tint-03)'
                    : `${cfg.bg}`,
                  border: n.is_read
                    ? '1px solid var(--tint-06)'
                    : `1px solid ${cfg.color}30`,
                }}
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-xl"
                  style={{ background: n.is_read ? 'var(--tint-05)' : cfg.bg }}>
                  {cfg.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className={`text-sm font-semibold ${n.is_read ? 'text-fg-2' : 'text-foreground'}`}>
                      {n.title}
                    </p>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <p className="text-xs text-fg-4 whitespace-nowrap">{timeAgo(n.created_at)}</p>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cfg.color }} />
                      )}
                    </div>
                  </div>
                  <p className={`text-sm mt-0.5 leading-relaxed ${n.is_read ? 'text-fg-4' : 'text-fg-1'}`}>
                    {n.message}
                  </p>
                </div>
              </button>
            )
          })
        )}
      </div>

      {hasMore && (
        <div className="text-center">
          <Button variant="ghost" onClick={loadMore} disabled={loading}
            className="text-fg-2 hover:text-foreground">
            {loading ? t('loadingMore') : t('loadMore')}
          </Button>
        </div>
      )}
    </div>
  )
}
