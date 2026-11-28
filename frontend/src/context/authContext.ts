import { createContext } from 'react'
import type { User } from '../types'

/** loading = a stored token is being checked against /auth/me. */
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

export interface AuthContextValue {
  status: AuthStatus
  user: User | null
  login: (email: string, password: string, remember: boolean) => Promise<User>
  signup: (fullName: string, email: string, password: string) => Promise<User>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
