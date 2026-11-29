/** Shared error / empty panels (same look as the forecast page's). */
import type { ReactNode } from 'react'
import Button from './Button'

export function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-6 sm:px-6">
      <p className="font-medium text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{message}</p>
      {onRetry && (
        <Button variant="ghost" onClick={onRetry} className="mt-4 h-10! px-4!">
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-display text-2xl text-ink">{title}</p>
      <div className="mx-auto mt-2 max-w-md text-sm text-ink-muted">{children}</div>
    </div>
  )
}
