/**
 * AppHome — placeholder for /app: greeting, link to the forecast, theme toggle and sign out.
 * The real dashboard (pages/app/Dashboard.tsx) replaces this in a later phase.
 */
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Logo from '../../components/common/Logo'
import ThemeToggle from '../../components/common/ThemeToggle'
import Button from '../../components/common/Button'

export default function AppHome() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const firstName = user?.full_name.split(' ')[0] ?? ''

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex items-center justify-between gap-4 border-b border-line/70 px-6 py-5 sm:px-10">
        <Logo to="/app" />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button variant="ghost" onClick={handleLogout} className="h-10! px-4!">
            Sign out
          </Button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16 sm:px-10">
        <section className="animate-fade-up w-full max-w-xl">
          <p className="eyebrow">Signed in</p>
          <h1 className="mt-3 font-display text-[2.6rem] leading-tight font-medium text-ink sm:text-5xl">
            Welcome, <span className="italic text-accent-soft">{firstName}</span>
          </h1>
          <p className="mt-4 text-[0.95rem] leading-relaxed text-ink-muted">
            Your account is ready. Ward maps and alerts are on their way in the next phases.
          </p>
          <Link
            to="/app/forecast"
            className="group mt-8 flex items-center justify-between gap-4 rounded-2xl border border-line/70 bg-base/50 px-5 py-4 shadow-soft transition-colors hover:border-accent"
          >
            <span>
              <span className="eyebrow block">Forecast</span>
              <span className="mt-1 block font-display text-2xl text-ink">72-hour AQI outlook</span>
            </span>
            <span aria-hidden="true" className="text-xl text-ink-muted transition-transform group-hover:translate-x-1 group-hover:text-ink">
              →
            </span>
          </Link>
          <p className="mt-8 border-t border-line/70 pt-6 text-sm text-ink-muted">
            Signed in as <span className="font-medium text-ink break-all">{user?.email}</span>
          </p>
        </section>
      </main>
    </div>
  )
}
