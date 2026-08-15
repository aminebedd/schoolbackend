'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore, type UserRole } from '@/store/auth'

const ROLE_REDIRECTS: Record<UserRole, string> = {
  ADMIN: '/admin/dashboard',
  TEACHER: '/teacher/dashboard',
  STUDENT: '/student/dashboard',
}

interface AuthGuardProps {
  children: React.ReactNode
  requiredRole?: UserRole
}

export function AuthGuard({ children, requiredRole }: AuthGuardProps) {
  const router = useRouter()
  const user = useAuthStore(state => state.user)
  // mounted becomes true only after the first client-side render so Zustand
  // has had time to rehydrate from localStorage before we check auth
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted) return
    if (!user) {
      router.replace('/login')
      return
    }
    if (requiredRole && user.role !== requiredRole) {
      router.replace(ROLE_REDIRECTS[user.role])
    }
  }, [mounted, user, router, requiredRole])

  if (!mounted || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-500/30 border-t-indigo-500 animate-spin" />
      </div>
    )
  }

  return <>{children}</>
}
