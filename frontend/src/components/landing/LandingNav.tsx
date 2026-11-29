/**
 * Landing nav — fixed, transparent over the hero; a thin glass bar with a hairline
 * border once the page has scrolled 40px. Signed-in users get "Open dashboard".
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../common/Logo'
import ThemeToggle from '../common/ThemeToggle'
import { cta } from './shared'

const LINKS = [
  { href: '#how', label: 'How it works' },
  { href: '#forecast', label: 'Forecast' },
  { href: '#proof', label: 'Proof' },
  { href: '#for-whom', label: 'For whom' },
]

export default function LandingNav({ signedIn }: { signedIn: boolean }) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setScrolled(window.scrollY > 40))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  return (
    <header
      className={[
        'fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-500',
        scrolled ? 'glass border-line/70' : 'border-transparent bg-transparent',
      ].join(' ')}
    >
      <nav aria-label="Primary" className="mx-auto flex h-[68px] w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-10">
        <Logo to="/" size={38} />

        <ul className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="text-[0.8rem] tracking-wide text-ink-muted transition-colors hover:text-ink">
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2 sm:gap-4">
          <ThemeToggle />
          {signedIn ? (
            <Link to="/app" className={cta('primary', 'sm')}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="hidden text-[0.8rem] tracking-wide text-ink-muted transition-colors hover:text-ink sm:inline">
                Sign in
              </Link>
              <Link to="/signup" className={cta('primary', 'sm')}>
                Get started
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}
