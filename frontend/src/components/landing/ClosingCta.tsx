/** Closing CTA — the same skyline, now clear (no haze): the visual payoff. Lazy-loaded. */
import { Link } from 'react-router-dom'
import { useTheme } from '../../hooks/useTheme'
import bgDark from '../../assets/BackgroundDark.png'
import bgLight from '../../assets/BackgroundLight.png'
import { cta, CONTAINER, FadeUp } from './shared'

export default function ClosingCta({ signedIn }: { signedIn: boolean }) {
  const { theme } = useTheme()
  return (
    <section aria-labelledby="closing-title" className="relative isolate overflow-hidden">
      <img
        src={theme === 'dark' ? bgDark : bgLight}
        alt="The Delhi skyline under a clear sky"
        loading="lazy"
        decoding="async"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
      />
      <div className="lp-clear-veil absolute inset-0 -z-10" aria-hidden="true" />
      <div className={`${CONTAINER} flex min-h-[78vh] flex-col items-center justify-center py-32 text-center`}>
        <FadeUp>
          <p className="eyebrow">72 hours ahead</p>
          <h2 id="closing-title" className="mt-5 font-display text-[3rem] leading-[1] font-medium tracking-[-0.015em] text-ink sm:text-[4.6rem] lg:text-[5.4rem]">
            Breathe with <span className="italic text-accent-soft">foresight.</span>
          </h2>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {signedIn ? (
              <Link to="/app" className={cta('primary')}>
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/signup" className={cta('primary')}>
                  Create your free account
                </Link>
                <Link to="/login" className={`${cta('ghost')} glass`}>
                  Sign in
                </Link>
              </>
            )}
          </div>
        </FadeUp>
      </div>
    </section>
  )
}
