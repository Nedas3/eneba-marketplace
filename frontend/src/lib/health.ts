import { useQuery } from '@tanstack/react-query'
import { apiGet } from './api'

export interface Health {
  status: 'ok' | 'degraded'
  db: 'ok' | 'error'
  pg_trgm: boolean
  time: string
}

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: 3,
  })
}
