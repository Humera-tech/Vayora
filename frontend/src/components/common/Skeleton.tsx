/** Skeleton — quiet pulsing placeholder block. Size it with className. */
export default function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-surface/40 ${className}`} />
}
