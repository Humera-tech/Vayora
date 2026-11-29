/**
 * AuthCard — editorial heading + body + footer for each auth form (no outer container/box).
 * A subtle "← Back to home" link (to the landing page) sits above the heading.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface AuthCardProps {
  eyebrow: string
  title: string
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

export default function AuthCard({ eyebrow, title, subtitle, children, footer }: AuthCardProps) {
  return (
    <section>
      <Link
        to="/"
        className="group mb-6 inline-flex items-center gap-1.5 rounded-md text-xs text-ink-muted transition-colors hover:text-accent-soft focus-visible:text-accent-soft"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="transition-transform group-hover:-translate-x-0.5"
        >
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        Back to home
      </Link>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 font-display text-[2.15rem] leading-tight font-medium text-ink">{title}</h2>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{subtitle}</p>}
      <div className="mt-8">{children}</div>
      {footer && <div className="mt-8 border-t border-line/70 pt-6 text-center text-sm text-ink-muted">{footer}</div>}
    </section>
  )
}
