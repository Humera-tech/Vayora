/** Sos (/app/sos) — placeholder until Phase 5 (SOS button and emergency contacts). */
import { Link } from 'react-router-dom'
import NavIcon from '../../components/layout/NavIcon'

export default function Sos() {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
      <div className="animate-fade-up rounded-2xl border border-dashed border-line px-6 py-14 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line text-ink-muted">
          <NavIcon name="sos" size={22} />
        </span>
        <p className="eyebrow mt-6">Safety</p>
        <h1 className="mt-2 font-display text-[2.2rem] leading-tight font-medium text-ink">SOS &amp; contacts</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
          One-tap SOS and your emergency contacts are coming in the next phase.
        </p>
        <Link to="/app" className="mt-6 inline-block text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
          Back to the dashboard
        </Link>
      </div>
    </main>
  )
}
