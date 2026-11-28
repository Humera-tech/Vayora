/** TextField — labelled input with inline error + optional trailing slot. */
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  error?: string | null
  hint?: ReactNode
  trailing?: ReactNode
  labelAside?: ReactNode
}

export default function TextField({ label, error, hint, trailing, labelAside, className = '', ...rest }: TextFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.78rem] font-medium tracking-wide text-ink-muted">
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={[
            'h-12 w-full rounded-xl border bg-canvas/50 px-4 text-[0.95rem] text-ink',
            'placeholder:text-ink-muted/60 outline-none transition-colors duration-200',
            'focus:border-accent-soft focus:bg-canvas/70 disabled:opacity-60',
            error ? 'border-danger/80' : 'border-line hover:border-accent/70',
            trailing ? 'pr-12' : '',
          ].join(' ')}
          {...rest}
        />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <div id={hintId} className="mt-2">
            {hint}
          </div>
        )
      )}
    </div>
  )
}
