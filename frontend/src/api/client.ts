/**
 * API: Axios instance (baseURL = VITE_API_URL + /api), JWT storage, Bearer interceptor,
 * and 401 handling (clear the session and send the user to /login).
 *
 * Only the access token is ever stored, never the password. "Remember me" puts it in
 * localStorage (survives browser restarts); otherwise sessionStorage (this tab only).
 */
import axios, { AxiosError } from 'axios'

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '')
const TOKEN_KEY = 'vayora-token'

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

// --- Token storage ---------------------------------------------------------

export const tokenStorage = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token: string, remember: boolean) {
    try {
      this.clear()
      ;(remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token)
    } catch {
      /* storage unavailable: the session just won't survive a refresh */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY)
      sessionStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

// --- Interceptors ----------------------------------------------------------

let onUnauthorized: (() => void) | null = null

/** AuthProvider registers this so a 401 clears React state and routes to /login. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

api.interceptors.request.use((config) => {
  const token = tokenStorage.get()
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // Only treat 401 as "session expired" when we actually sent a token.
    // A 401 from POST /auth/login is just wrong credentials and is shown in the form.
    const sentToken = Boolean(error.config?.headers?.Authorization)
    if (error.response?.status === 401 && sentToken) {
      tokenStorage.clear()
      if (onUnauthorized) onUnauthorized()
      else if (window.location.pathname.startsWith('/app')) window.location.replace('/login')
    }
    return Promise.reject(error)
  },
)

// --- Error messages --------------------------------------------------------

/** Turn an API error into a sentence for FormAlert (FastAPI uses {detail: string | [{msg}]}). */
export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return err.code === 'ECONNABORTED'
        ? 'The server took too long to respond. Please try again.'
        : "Can't reach the server. Check your connection and try again."
    }
    const detail = (err.response.data as { detail?: unknown } | undefined)?.detail
    if (typeof detail === 'string' && detail) return detail
    if (Array.isArray(detail) && detail.length > 0) {
      const msg = (detail[0] as { msg?: unknown })?.msg
      if (typeof msg === 'string' && msg) return msg.replace(/^Value error, /, '')
    }
    if (err.response.status >= 500) return 'The server ran into a problem. Please try again shortly.'
  }
  return fallback
}

export function isUnauthorized(err: unknown): boolean {
  return axios.isAxiosError(err) && err.response?.status === 401
}
