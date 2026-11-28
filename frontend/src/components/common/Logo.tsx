/** Logo — Vayora mark (theme-aware PNG, cropped to a circular seal) + wordmark. */
import { Link } from 'react-router-dom'
import { useTheme } from '../../hooks/useTheme'
import logoDark from '../../assets/LogoDark.png'
import logoLight from '../../assets/LogoLight.png'

/** compact: the seal only (used by the collapsed sidebar). */
export default function Logo({ to = '/login', compact = false, size = 44 }: { to?: string; compact?: boolean; size?: number }) {
  const { theme } = useTheme()
  return (
    <Link to={to} className="group inline-flex w-fit items-center gap-3" aria-label="Vayora home">
      <span
        className="relative block shrink-0 overflow-hidden rounded-full border border-line shadow-soft"
        style={{ width: size, height: size }}
      >
        <img
          src={theme === 'dark' ? logoDark : logoLight}
          alt=""
          className="h-full w-full scale-[1.45] object-cover object-[50%_52%]"
        />
      </span>
      {!compact && <span className="font-display text-2xl font-medium tracking-[0.18em] text-ink">VAYORA</span>}
    </Link>
  )
}
