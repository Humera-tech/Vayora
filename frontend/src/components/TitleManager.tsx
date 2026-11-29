/** TitleManager — sets document.title per route ("Vayora · Forecast" etc.). Renders nothing. */
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { routeMeta } from './layout/navigation'

const PUBLIC_TITLES: Record<string, string> = {
  '/': 'Know your air before you breathe it',
  '/login': 'Sign in',
  '/signup': 'Create account',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Reset password',
}

function titleFor(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path in PUBLIC_TITLES) return PUBLIC_TITLES[path]
  if (path === '/app' || path.startsWith('/app/')) {
    const meta = routeMeta(path)
    // routeMeta falls back to Dashboard; only trust it for real app routes.
    return path === '/app' || meta.title !== 'Dashboard' ? meta.title : 'Page not found'
  }
  return 'Page not found'
}

export default function TitleManager() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = `Vayora · ${titleFor(pathname)}`
  }, [pathname])
  return null
}
