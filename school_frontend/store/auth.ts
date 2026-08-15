'use client'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT'

export interface User {
  id: number
  email: string
  first_name: string
  last_name: string
  full_name: string
  role: UserRole
  is_active: boolean
  is_super_admin: boolean
  created_at: string
}

interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  setUser: (user: User) => void
  setAccessToken: (token: string) => void
  setRefreshToken: (token: string) => void
  setAuth: (user: User, accessToken: string, refreshToken?: string) => void
  logout: () => void
}

function setCookie(name: string, value: string) {
  if (typeof document === 'undefined') return
  document.cookie = `${name}=${value}; path=/; SameSite=Lax`
}

function clearCookie(name: string) {
  if (typeof document === 'undefined') return
  document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      setUser: (user) => set({ user }),
      setAccessToken: (token) => set({ accessToken: token }),
      setRefreshToken: (token) => set({ refreshToken: token }),
      setAuth: (user, accessToken, refreshToken) => {
        // Write cookies so proxy.ts middleware (Turbopack) can read them
        setCookie('accessToken', accessToken)
        setCookie('userRole', user.role)
        if (refreshToken !== undefined) setCookie('refreshToken', refreshToken)
        set({ user, accessToken, ...(refreshToken !== undefined ? { refreshToken } : {}) })
      },
      logout: () => {
        clearCookie('accessToken')
        clearCookie('refreshToken')
        clearCookie('userRole')
        set({ user: null, accessToken: null, refreshToken: null })
      },
    }),
    {
      name: 'excellence-auth',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
      // Re-write cookies after page reload so proxy.ts middleware keeps working
      onRehydrateStorage: () => (state) => {
        if (!state) return
        if (state.accessToken) setCookie('accessToken', state.accessToken)
        if (state.user) setCookie('userRole', state.user.role)
        if (state.refreshToken) setCookie('refreshToken', state.refreshToken)
      },
    }
  )
)
