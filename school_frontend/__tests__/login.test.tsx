import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Minimal mock for next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/login',
}))

// Minimal mock for react-hot-toast
vi.mock('react-hot-toast', () => ({
  default: { error: vi.fn(), success: vi.fn() },
  __esModule: true,
}))

// Mock the auth store
vi.mock('@/store/auth', () => ({
  useAuthStore: () => ({ setAuth: vi.fn(), user: null }),
}))

// Mock axios api
vi.mock('@/lib/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
  },
}))

describe('Login form', () => {
  it('renders email and password inputs', async () => {
    const { default: LoginPage } = await import('@/app/(auth)/login/page')
    render(<LoginPage />)
    expect(screen.getByPlaceholderText(/email/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/password/i)).toBeInTheDocument()
  })

  it('shows submit button', async () => {
    const { default: LoginPage } = await import('@/app/(auth)/login/page')
    render(<LoginPage />)
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('disables submit when fields are empty', async () => {
    const { default: LoginPage } = await import('@/app/(auth)/login/page')
    render(<LoginPage />)
    const btn = screen.getByRole('button', { name: /sign in/i })
    expect(btn).toBeDisabled()
  })

  it('enables submit when both fields filled', async () => {
    const user = userEvent.setup()
    const { default: LoginPage } = await import('@/app/(auth)/login/page')
    render(<LoginPage />)
    await user.type(screen.getByPlaceholderText(/email/i), 'admin@test.com')
    await user.type(screen.getByPlaceholderText(/password/i), 'password123')
    const btn = screen.getByRole('button', { name: /sign in/i })
    expect(btn).not.toBeDisabled()
  })
})
