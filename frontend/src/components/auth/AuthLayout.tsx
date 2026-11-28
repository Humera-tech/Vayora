/**
 * AuthLayout — two-panel shell shared by /login, /signup, /forgot-password.
 * The brand panel stays mounted while the right panel swaps via <Outlet />.
 * The right side has no container: forms sit directly on the main background.
 */
import { Outlet, useLocation } from 'react-router-dom'
import BrandPanel from './BrandPanel'
import ThemeToggle from '../common/ThemeToggle'

export default function AuthLayout() {
  const { pathname } = useLocation()

  return (
    <div className="relative grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <ThemeToggle className="absolute top-5 right-5 z-20 sm:top-8 sm:right-8" />

      <BrandPanel />

      <main className="flex items-start justify-center px-6 pt-10 pb-14 sm:px-10 sm:pt-12 lg:items-center lg:px-14 lg:py-20">
        {/* key on pathname re-runs the entrance animation when switching forms */}
        <div key={pathname} className="animate-fade-up w-full max-w-[420px]">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
