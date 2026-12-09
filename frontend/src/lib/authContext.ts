import { createContext, use } from 'react'

export interface User {
  id: number
  name: string
  email: string
}

export interface RegisterInput {
  name: string
  email: string
  password: string
  password_confirmation: string
}

export type AuthStatus = 'loading' | 'guest' | 'authenticated' | 'error'

export interface AuthContextValue {
  user: User | null
  status: AuthStatus
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = use(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
