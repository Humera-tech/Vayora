/**
 * ProtectedRoute — redirects to /login when no JWT, to /onboarding when not onboarded,
 * and blocks admin pages for non-admins.
 * TODO (Phase 4): implement with AuthContext + React Router <Navigate>.
 */
import type { ReactNode } from 'react'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  return <>{children}</>
}
