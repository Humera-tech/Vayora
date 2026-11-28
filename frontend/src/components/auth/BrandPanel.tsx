/**
 * BrandPanel — left side of the auth screens: Delhi skyline (per theme),
 * a slow-drifting haze overlay, the Vayora mark, tagline and description.
 */
import { useTheme } from '../../hooks/useTheme'
import bgDark from '../../assets/BackgroundDark.png'
import bgLight from '../../assets/BackgroundLight.png'
import Logo from '../common/Logo'

export default function BrandPanel() {
  const { theme } = useTheme()

  return (
    <aside className="relative isolate flex min-h-[15rem] overflow-hidden lg:min-h-dvh">
      {/* Both images stay mounted so switching theme cross-fades instead of flashing. */}
      <img
        src={bgDark}
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 -z-20 h-full w-full object-cover object-[70%_center] transition-opacity duration-700 ${
          theme === 'dark' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <img
        src={bgLight}
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 -z-20 h-full w-full object-cover object-[70%_center] transition-opacity duration-700 ${
          theme === 'light' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Haze: soft vertical wash + a slow drifting mist band */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10"
        style={{
          background:
            'linear-gradient(180deg, var(--v-haze) 0%, transparent 35%, transparent 55%, var(--v-bg-main) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="animate-drift absolute -inset-x-1/4 bottom-[18%] -z-10 h-1/3 opacity-60 blur-3xl"
        style={{
          background: 'radial-gradient(ellipse at center, color-mix(in srgb, var(--v-accent-2) 22%, transparent), transparent 70%)',
        }}
      />
      {/* Hairline separating the panels on desktop */}
      <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-px bg-line/70 lg:block" />

      <div className="flex w-full flex-col justify-between gap-8 p-6 sm:p-10 lg:p-14">
        <Logo />

        <div className="animate-fade-up max-w-md pb-2 lg:pb-10">
          <p className="eyebrow mb-4 hidden sm:block">Delhi · 72-hour air-quality outlook</p>
          <h1 className="font-display text-[2.1rem] leading-[1.05] font-medium text-ink sm:text-5xl lg:text-[3.6rem]">
            Predicting Pollution.
            <br />
            <span className="italic text-accent-soft">Enabling Action.</span>
          </h1>
          <p className="mt-5 hidden max-w-sm text-[0.95rem] leading-relaxed text-ink-muted sm:block">
            Vayora forecasts air quality across Delhi up to three days ahead, with honest uncertainty
            ranges and clear guidance, so you can plan before the haze arrives.
          </p>
        </div>
      </div>
    </aside>
  )
}
