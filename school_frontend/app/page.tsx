'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore, type UserRole } from '@/store/auth'

const ROLE_REDIRECTS: Record<UserRole, string> = {
  ADMIN: '/admin/dashboard',
  TEACHER: '/teacher/dashboard',
  STUDENT: '/student/dashboard',
}

export default function RootPage() {
  const router = useRouter()

  useEffect(() => {
    const { user } = useAuthStore.getState()
    if (user) {
      router.replace(ROLE_REDIRECTS[user.role] ?? '/login')
    } else {
      router.replace('/login')
    }
  }, [])

  return null
}
