import api from './api'

export const authApi = {
  requestPasswordOtp: (email: string) =>
    api.post<{ detail: string }>('/api/auth/password/otp/request/', { email }).then(r => r.data),

  confirmPasswordOtp: (email: string, otp: string, new_password: string) =>
    api.post<{ detail: string }>('/api/auth/password/otp/confirm/', { email, otp, new_password }).then(r => r.data),
}
