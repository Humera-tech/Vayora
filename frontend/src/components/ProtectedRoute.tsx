/**
 * Route guards built on AuthContext.
 * - ProtectedRoute: signed-out users go to /login (and come back afterwards). adminOnly sends non-admins to /app.
 * - GuestRoute: signed-in users visiting /login, /signup or /forgot-password go to /app.
 * - RootRedirect: "/" goes to /app when signed in, otherwise /login.
 * TODO (later phase): redirect to /onboarding when the user hasn't finished onboarding.
 */
import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Loader from './common/Loader'
import { postLoginPath } from '../utils/redirect'

function SessionLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas text-ink-muted">
      <Loader size={22} label="Checking your session" />
    </div>
  )
}

export default function ProtectedRoute({ children, adminOnly = false }: { children?: ReactNode; adminOnly?: boolean }) {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <SessionLoader />
  if (status === 'anonymous' || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (adminOnly && user.role !== 'admin') return <Navigate to="/app" replace />
  return <>{children ?? <Outlet />}</>
}

export function GuestRoute() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') {
    return (
      <div className="flex justify-center py-10 text-ink-muted">
        <Loader size={20} label="Checking your session" />
      </div>
    )
  }
  if (status === 'authenticated') return <Navigate to={postLoginPath(location.state)} replace />
  return <Outlet />
}

export function RootRedirect() {
  const { status } = useAuth()
  if (status === 'loading') return <SessionLoader />
  return <Navigate to={status === 'authenticated' ? '/app' : '/login'} replace />
}
