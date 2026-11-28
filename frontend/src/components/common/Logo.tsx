/** Logo — Vayora mark (theme-aware PNG, cropped to a circular seal) + wordmark. */
import { Link } from 'react-router-dom'
import { useTheme } from '../../hooks/useTheme'
import logoDark from '../../assets/LogoDark.png'
import logoLight from '../../assets/LogoLight.png'

export default function Logo({ to = '/login' }: { to?: string }) {
  const { theme } = useTheme()
  return (
    <Link to={to} className="group inline-flex w-fit items-center gap-3" aria-label="Vayora home">
      <span className="relative block h-11 w-11 overflow-hidden rounded-full border border-line shadow-soft">
        <img
          src={theme === 'dark' ? logoDark : logoLight}
          alt=""
          className="h-full w-full scale-[1.45] object-cover object-[50%_52%]"
        />
      </span>
      <span className="font-display text-2xl font-medium tracking-[0.18em] text-ink">VAYORA</span>
    </Link>
  )
}
