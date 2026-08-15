import api from './api'

export interface Speciality {
  id: number
  name: string
  created_at: string
}

export interface AcademicLevel {
  id: number
  name: string
  created_at: string
}

export const settingsApi = {
  specialities: {
    list: () =>
      api.get<Speciality[]>('/api/settings/specialities/').then(r => r.data),
    create: (name: string) =>
      api.post<Speciality>('/api/settings/specialities/', { name }).then(r => r.data),
    update: (id: number, name: string) =>
      api.patch<Speciality>(`/api/settings/specialities/${id}/`, { name }).then(r => r.data),
    delete: (id: number) =>
      api.delete(`/api/settings/specialities/${id}/`),
  },
  levels: {
    list: () =>
      api.get<AcademicLevel[]>('/api/settings/levels/').then(r => r.data),
    create: (name: string) =>
      api.post<AcademicLevel>('/api/settings/levels/', { name }).then(r => r.data),
    update: (id: number, name: string) =>
      api.patch<AcademicLevel>(`/api/settings/levels/${id}/`, { name }).then(r => r.data),
    delete: (id: number) =>
      api.delete(`/api/settings/levels/${id}/`),
  },
}
