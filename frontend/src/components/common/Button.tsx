/** Button — shared button styles with a built-in loading state. */
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import Loader from './Loader'

type Variant = 'primary' | 'ghost' | 'link'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
  loadingText?: string
  fullWidth?: boolean
  children: ReactNode
}

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-ink text-canvas hover:bg-ink/85 border border-transparent shadow-soft ' +
    'disabled:hover:bg-ink',
  ghost: 'bg-transparent text-ink border border-line hover:border-accent hover:bg-base/60',
  link: 'bg-transparent text-ink-muted hover:text-ink underline-offset-4 hover:underline px-0 py-0 h-auto',
}

export default function Button({
  variant = 'primary',
  loading = false,
  loadingText,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading
  const sizing = variant === 'link' ? '' : 'h-12 px-6 rounded-xl text-sm tracking-wide'
  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center gap-2.5 font-medium',
        'transition-colors duration-200 cursor-pointer',
        'disabled:cursor-not-allowed disabled:opacity-60',
        sizing,
        VARIANTS[variant],
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {loading && <Loader size={15} label={loadingText ?? 'Loading'} />}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  )
}
