/** AuthCard — glass card with an editorial heading used by each auth form. */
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
    <section className="glass rounded-3xl border border-line/60 p-7 shadow-soft sm:p-9">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 font-display text-[2.15rem] leading-tight font-medium text-ink">{title}</h2>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{subtitle}</p>}
      <div className="mt-8">{children}</div>
      {footer && <div className="mt-8 border-t border-line/70 pt-6 text-center text-sm text-ink-muted">{footer}</div>}
    </section>
  )
}
