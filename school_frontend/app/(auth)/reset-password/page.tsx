'use client'
import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Eye, EyeOff, Loader2, BookOpen, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { authApi } from '@/lib/auth-api'
import { LanguageSwitcher } from '@/components/language-switcher'

function ResetPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useTranslations('auth.resetPassword')
  const tAuth = useTranslations('auth')
  const tCommon = useTranslations('common')

  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !otp || !newPassword || !confirmPassword) {
      toast.error(t('fillAllFields'))
      return
    }
    if (otp.length !== 6) {
      toast.error(t('otpLength'))
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error(t('passwordMismatch'))
      return
    }
    setIsLoading(true)
    try {
      await authApi.confirmPasswordOtp(email, otp, newPassword)
      toast.success(t('successMessage'))
      router.push('/login')
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string; new_password?: string[] } } })
        ?.response?.data
      toast.error(detail?.detail || detail?.new_password?.[0] || t('invalidOtp'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1e1b4b 50%, #0F172A 100%)' }}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full opacity-10"
          style={{ background: 'radial-gradient(circle, #6366f1, transparent)' }} />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full opacity-10"
          style={{ background: 'radial-gradient(circle, #6366f1, transparent)' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full opacity-5"
          style={{ background: 'radial-gradient(circle, #818cf8, transparent)' }} />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-3">
            <LanguageSwitcher />
          </div>
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mb-4 shadow-lg overflow-hidden"
            style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)' }}>
            <BookOpen className="w-10 h-10" style={{ color: '#818cf8' }} />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">{tAuth('appName')}</h1>
          <p className="text-slate-400 mt-1 text-sm">{tAuth('tagline')}</p>
        </div>

        <Card className="border-0 shadow-2xl"
          style={{ background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <CardHeader className="pb-4 pt-6 px-6">
            <CardTitle className="text-xl font-semibold text-white">{t('title')}</CardTitle>
            <CardDescription style={{ color: '#94a3b8' }}>
              {t('description')}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium" style={{ color: '#cbd5e1' }}>
                  {t('email')}
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t('emailPlaceholder')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  autoComplete="email"
                  className="h-11 text-white placeholder:text-slate-500 focus-visible:ring-indigo-500"
                  style={{
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.15)',
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="otp" className="text-sm font-medium" style={{ color: '#cbd5e1' }}>
                  {t('otp')}
                </Label>
                <Input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  placeholder={t('otpPlaceholder')}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={isLoading}
                  maxLength={6}
                  autoComplete="one-time-code"
                  className="h-11 text-white tracking-[0.5em] placeholder:tracking-normal placeholder:text-slate-500 focus-visible:ring-indigo-500"
                  style={{
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.15)',
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newPassword" className="text-sm font-medium" style={{ color: '#cbd5e1' }}>
                  {t('newPassword')}
                </Label>
                <div className="relative">
                  <Input
                    id="newPassword"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isLoading}
                    autoComplete="new-password"
                    className="h-11 pe-10 text-white placeholder:text-slate-500 focus-visible:ring-indigo-500"
                    style={{
                      background: 'rgba(255,255,255,0.07)',
                      border: '1px solid rgba(255,255,255,0.15)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 transition-colors"
                    style={{ color: '#64748b' }}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-sm font-medium" style={{ color: '#cbd5e1' }}>
                  {t('confirmPassword')}
                </Label>
                <Input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                  autoComplete="new-password"
                  className="h-11 text-white placeholder:text-slate-500 focus-visible:ring-indigo-500"
                  style={{
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.15)',
                  }}
                />
              </div>

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full h-11 font-semibold text-white shadow-lg transition-all duration-200 hover:shadow-indigo-500/25 hover:scale-[1.01] active:scale-[0.99]"
                style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t('submitting')}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4" />
                    {t('submit')}
                  </span>
                )}
              </Button>
            </form>

            <Link
              href="/login"
              className="mt-5 flex items-center justify-center gap-1.5 text-sm transition-colors hover:text-indigo-400"
              style={{ color: '#94a3b8' }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('backToLogin')}
            </Link>
          </CardContent>
        </Card>

        <p className="text-center text-xs mt-6" style={{ color: '#475569' }}>
          {tCommon('footerRights', { year: new Date().getFullYear() })}
        </p>
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  )
}
