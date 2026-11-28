/**
 * BrandPanel — Vayora mark, tagline and description, set directly on the
 * full-screen background (no container). Background lives in AuthBackground.
 */
import Logo from '../common/Logo'

export default function BrandPanel() {
  return (
    <div className="flex flex-col justify-between gap-6 px-6 pt-6 sm:px-10 sm:pt-10 lg:min-h-dvh lg:px-14 lg:py-14">
      <Logo />

      <div className="animate-fade-up max-w-md lg:pb-6">
        <p className="eyebrow mb-4 hidden sm:block">Delhi · 72-hour air-quality outlook</p>
        <h1 className="font-display text-[2rem] leading-[1.05] font-medium text-ink sm:text-5xl lg:text-[3.6rem]">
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
  )
}
