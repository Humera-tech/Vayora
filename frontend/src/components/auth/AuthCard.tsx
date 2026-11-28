/** AuthCard — editorial heading + body + footer for each auth form (no outer container/box). */
import type { ReactNode } from 'react'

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
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 font-display text-[2.15rem] leading-tight font-medium text-ink">{title}</h2>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{subtitle}</p>}
      <div className="mt-8">{children}</div>
      {footer && <div className="mt-8 border-t border-line/70 pt-6 text-center text-sm text-ink-muted">{footer}</div>}
    </section>
  )
}
