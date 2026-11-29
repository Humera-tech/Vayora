/**
 * Hero — "Haze that clears".
 * Full-viewport Delhi skyline (by theme) under three slow-drifting haze layers whose
 * density and warmth follow the AQI shown in the live card (--haze, 0..1). Over the
 * first ~400px of scroll the haze lifts and the skyline sharpens (--lift, 0..1, set
 * per animation frame). Reduced motion: static, light haze; no drift, no lift.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import type { FeaturedStation, LandingData } from '../../api/public'
import { useTheme } from '../../hooks/useTheme'
import bgDark from '../../assets/BackgroundDark.png'
import bgLight from '../../assets/BackgroundLight.png'
import LiveForecastCard from './LiveForecastCard'
import Ticker from './Ticker'
import { cta, CONTAINER, useOnScreen, useReducedMotion } from './shared'

const LIFT_DISTANCE = 400

/** AQI → haze density: clean air is a faint veil, Severe is thick. */
function hazeFor(aqi: number | null | undefined): number {
  if (aqi == null) return 0.5
  return Math.min(1, Math.max(0.18, (aqi - 40) / 360))
}

export default function Hero({
  data,
  isSample,
  featuredFromSample,
  signedIn,
}: {
  data: LandingData | null
  isSample: boolean
  featuredFromSample: boolean
  signedIn: boolean
}) {
  const { theme } = useTheme()
  const reduced = useReducedMotion()
  const ref = useRef<HTMLElement>(null)
  const onScreen = useOnScreen(ref)
  const [aqi, setAqi] = useState<number | null>(null)

  const onStationChange = useCallback((s: FeaturedStation) => setAqi(s.aqi), [])

  // Scroll-linked lift: write a CSS variable once per frame, only while visible.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduced) {
      el.style.setProperty('--lift', '0')
      return
    }
    let raf = 0
    const update = () => {
      raf = 0
      const lift = Math.min(1, Math.max(0, window.scrollY / LIFT_DISTANCE))
      el.style.setProperty('--lift', lift.toFixed(3))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [reduced])

  const bg = theme === 'dark' ? bgDark : bgLight
  const haze = reduced ? Math.min(0.45, hazeFor(aqi)) : hazeFor(aqi)

  return (
    <section
      ref={ref}
      aria-labelledby="hero-title"
      className={`lp-hero relative isolate flex min-h-[100svh] flex-col overflow-hidden ${onScreen ? '' : 'is-paused'}`}
      style={{ '--haze': haze.toFixed(3) } as CSSProperties}
    >
      {/* Skyline: a sharp copy under a softened copy that fades out as the haze lifts. */}
      <div className="absolute inset-0 -z-30">
        <img
          src={bg}
          alt="The Delhi skyline seen through winter haze"
          fetchPriority="high"
          decoding="async"
          className="lp-sky absolute inset-0 h-full w-full object-cover object-center"
        />
        <img src={bg} alt="" aria-hidden="true" decoding="async" className="lp-sky-soft absolute inset-0 h-full w-full object-cover object-center" />
      </div>

      {/* Haze: three layers, each an outer (scroll lift) + inner (slow drift). */}
      <div className="lp-haze absolute inset-0 -z-20" aria-hidden="true">
        <div className="lp-haze-layer lp-haze-1"><div /></div>
        <div className="lp-haze-layer lp-haze-2"><div /></div>
        <div className="lp-haze-layer lp-haze-3"><div /></div>
      </div>

      {/* Legibility veil: darker behind the text, fading into the page below. */}
      <div className="lp-veil absolute inset-0 -z-10" aria-hidden="true" />

      <div className={`${CONTAINER} grid flex-1 items-center gap-12 pt-[112px] pb-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:gap-16 lg:pt-[96px]`}>
        <div className="max-w-[40rem]">
          <p className="eyebrow lp-enter">Air intelligence for Delhi</p>
          <h1
            id="hero-title"
            className="lp-enter mt-6 font-display text-[3.1rem] leading-[0.98] font-medium tracking-[-0.015em] text-ink sm:text-[4.4rem] lg:text-[5.2rem]"
            style={{ animationDelay: '80ms' }}
          >
            <span className="block">Know your air</span>
            <span className="block italic text-accent-soft">before you breathe it.</span>
          </h1>
          <p className="lp-enter mt-7 max-w-[34rem] text-[1.02rem] leading-relaxed text-ink-muted sm:text-[1.08rem]" style={{ animationDelay: '180ms' }}>
            Ward-level AQI forecasts 72 hours ahead, early warnings that come with a probability, and clear
            actions for every citizen, school and hospital.
          </p>
          <div className="lp-enter mt-9 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: '280ms' }}>
            <Link to={signedIn ? '/app' : '/signup'} className={cta('primary')}>
              {signedIn ? 'Open dashboard' : 'Get started'}
            </Link>
            <a href="#how" className={cta('ghost')}>
              See how it works <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>

        <div className="lp-enter w-full max-w-[420px] lg:justify-self-end" style={{ animationDelay: '380ms' }}>
          <LiveForecastCard
            featured={data?.featured ?? null}
            mode={data?.mode ?? 'live'}
            issuedAt={data?.issued_at ?? null}
            sample={isSample || featuredFromSample}
            onStationChange={onStationChange}
            active={onScreen}
          />
        </div>
      </div>

      <Ticker stations={data?.stations ?? null} paused={!onScreen} />
    </section>
  )
}
