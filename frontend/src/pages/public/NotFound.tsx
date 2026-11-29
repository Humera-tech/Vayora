/** NotFound — 404 page in the Vayora style (any unknown route). */
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useTheme } from '../../hooks/useTheme'
import Logo from '../../components/common/Logo'
import ThemeToggle from '../../components/common/ThemeToggle'
import bgDark from '../../assets/BackgroundDark.png'
import bgLight from '../../assets/BackgroundLight.png'

export default function NotFound() {
  const { status } = useAuth()
  const { theme } = useTheme()
  const home = status === 'authenticated' ? '/app' : '/'

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-canvas">
      <img src={theme === 'dark' ? bgDark : bgLight} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-40" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-canvas/60 to-canvas" />
      <div className="flex items-center justify-between px-6 py-6 sm:px-10">
        <Logo to="/" />
        <ThemeToggle />
      </div>
      <main className="flex flex-1 items-center px-6 pb-24 sm:px-10">
        <div className="animate-fade-up mx-auto w-full max-w-2xl">
          <p className="eyebrow">Error 404</p>
          <h1 className="mt-4 font-display text-[3rem] leading-[1.05] font-medium text-ink sm:text-[4.2rem]">
            This page is lost in the <span className="italic text-accent-soft">haze.</span>
          </h1>
          <p className="mt-4 max-w-md text-[0.98rem] leading-relaxed text-ink-muted">
            The link may be old or mistyped. Let's get you back to clearer air.
          </p>
          <Link
            to={home}
            className="mt-8 inline-flex h-12 items-center rounded-xl bg-ink px-6 text-sm font-medium tracking-wide text-canvas shadow-soft hover:bg-ink/85"
          >
            {status === 'authenticated' ? 'Back to the dashboard' : 'Back to home'}
          </Link>
        </div>
      </main>
    </div>
  )
}
