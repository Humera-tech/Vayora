/**
 * AuthLayout — one seamless screen shared by /login, /signup, /forgot-password.
 * Full-screen skyline behind everything; branding sits on the background at left,
 * the form floats at right as the only glass panel. The form swaps via <Outlet />.
 */
import { Outlet, useLocation } from 'react-router-dom'
import AuthBackground from './AuthBackground'
import BrandPanel from './BrandPanel'
import ThemeToggle from '../common/ThemeToggle'

export default function AuthLayout() {
  const { pathname } = useLocation()

  return (
    <div className="relative isolate min-h-dvh">
      <AuthBackground />
      <ThemeToggle className="absolute top-5 right-5 z-20 sm:top-8 sm:right-8" />

      <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <BrandPanel />

        <main className="flex items-start justify-center px-5 pt-8 pb-12 sm:px-10 lg:items-center lg:py-16 lg:pr-14">
          {/* key on pathname re-runs the entrance animation when switching forms */}
          <div key={pathname} className="animate-fade-up w-full max-w-[26rem]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
