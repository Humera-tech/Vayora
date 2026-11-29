/**
 * Landing (/) — public; signed-in users see it too, with "Open dashboard" as the CTA.
 * One story told on scroll: Delhi's air is invisible and uneven → Vayora sees it coming
 * → it tells you what to do → and it proves it was right.
 * All data comes from one public, cached endpoint (GET /api/public/landing) with a
 * frozen real-replay fallback. Sections live in components/landing/.
 */
import { useAuth } from '../../hooks/useAuth'
import LandingNav from '../../components/landing/LandingNav'
import Hero from '../../components/landing/Hero'
import ProblemSection from '../../components/landing/ProblemSection'
import HowItWorks from '../../components/landing/HowItWorks'
import ProofSection from '../../components/landing/ProofSection'
import FeaturesBento from '../../components/landing/FeaturesBento'
import Audiences from '../../components/landing/Audiences'
import ClosingCta from '../../components/landing/ClosingCta'
import LandingFooter from '../../components/landing/LandingFooter'
import { useLandingData } from '../../components/landing/useLandingData'

export default function Landing() {
  const { status } = useAuth()
  const signedIn = status === 'authenticated'
  const { data, isSample, featuredFromSample } = useLandingData()
  const lead = data?.featured[0] ?? null

  return (
    <div className="landing min-h-dvh bg-canvas text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas">
        Skip to content
      </a>
      <LandingNav signedIn={signedIn} />
      <main id="main">
        <Hero data={data} isSample={isSample} featuredFromSample={featuredFromSample} signedIn={signedIn} />
        <ProblemSection data={data} />
        <HowItWorks featured={lead} />
        <ProofSection metrics={data?.metrics ?? null} story={data?.story ?? null} />
        <FeaturesBento featured={lead} />
        <Audiences />
        <ClosingCta signedIn={signedIn} />
      </main>
      <LandingFooter />
    </div>
  )
}
