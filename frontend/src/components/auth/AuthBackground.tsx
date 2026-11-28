/**
 * AuthBackground — full-screen Delhi skyline (per theme) fixed behind the whole
 * auth screen, with a drifting haze and a left→right readability scrim.
 */
import { useTheme } from '../../hooks/useTheme'
import bgDark from '../../assets/BackgroundDark.png'
import bgLight from '../../assets/BackgroundLight.png'

export default function AuthBackground() {
  const { theme } = useTheme()

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas">
      {/* Both images stay mounted so switching theme cross-fades instead of flashing. */}
      <img
        src={bgDark}
        alt=""
        className={`absolute inset-0 h-full w-full object-cover object-[70%_center] transition-opacity duration-700 ${
          theme === 'dark' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <img
        src={bgLight}
        alt=""
        className={`absolute inset-0 h-full w-full object-cover object-[70%_center] transition-opacity duration-700 ${
          theme === 'light' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Haze: soft top/bottom wash + a slow drifting mist band */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, var(--v-haze) 0%, transparent 30%, transparent 65%, color-mix(in srgb, var(--v-bg-main) 70%, transparent) 100%)',
        }}
      />
      <div
        className="animate-drift absolute -inset-x-1/4 bottom-[16%] h-1/3 opacity-60 blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, color-mix(in srgb, var(--v-accent-2) 22%, transparent), transparent 70%)',
        }}
      />

      {/* Readability scrim — theme-aware because it's built from --v-bg-main */}
      <div className="auth-scrim absolute inset-0" />
    </div>
  )
}
