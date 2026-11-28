/** FormAlert — form-level message (errors announced to screen readers). */
import type { ReactNode } from 'react'

export default function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  const isError = tone === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={[
        'mb-6 flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed',
        isError ? 'border-danger/40 bg-danger/10 text-ink' : 'border-line bg-base/60 text-ink-muted',
      ].join(' ')}
    >
      <span aria-hidden="true" className={`mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full ${isError ? 'bg-danger' : 'bg-accent'}`} />
      <span>{children}</span>
    </div>
  )
}
