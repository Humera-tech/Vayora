/**
 * AuthProvider — holds the current user, exposes login/signup/logout, and restores
 * the session on refresh by calling /auth/me with the stored token.
 * Must be rendered inside <BrowserRouter> (it navigates to /login on a 401).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import * as authApi from '../api/auth'
import { isUnauthorized, setUnauthorizedHandler, tokenStorage } from '../api/client'
import { AuthContext, type AuthContextValue, type AuthStatus } from './authContext'
import type { User } from '../types'

export default function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>(() => (tokenStorage.get() ? 'loading' : 'anonymous'))

  // Any authenticated request that comes back 401 ends the session. Only app pages send
  // the user to /login; public pages (the landing page "/") just continue signed out, so
  // an expired stored token never bounces a visitor off the landing page.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      setStatus('anonymous')
      if (window.location.pathname.startsWith('/app')) navigate('/login', { replace: true })
    })
    return () => setUnauthorizedHandler(null)
  }, [navigate])

  // Restore the session on first load.
  useEffect(() => {
    if (!tokenStorage.get()) return
    let cancelled = false
    authApi
      .me()
      .then((u) => {
        if (cancelled) return
        setUser(u)
        setStatus('authenticated')
      })
      .catch((err) => {
        if (cancelled) return
        // 401 already cleared the token. For other failures (server down) keep the
        // token so a later refresh can restore the session, but treat as signed out now.
        if (isUnauthorized(err)) tokenStorage.clear()
        setUser(null)
        setStatus('anonymous')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    const res = await authApi.login({ email, password })
    tokenStorage.set(res.access_token, remember)
    setUser(res.user)
    setStatus('authenticated')
    return res.user
  }, [])

  const signup = useCallback(async (fullName: string, email: string, password: string) => {
    const res = await authApi.signup({ full_name: fullName, email, password })
    // Signup has no "remember me" box; keep the new account signed in on this device.
    tokenStorage.set(res.access_token, true)
    setUser(res.user)
    setStatus('authenticated')
    return res.user
  }, [])

  const logout = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, signup, logout }),
    [status, user, login, signup, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
