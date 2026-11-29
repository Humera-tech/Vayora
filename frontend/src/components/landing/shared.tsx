/**
 * Landing primitives: motion hooks (reduced motion, in-view, off-screen pause),
 * FadeUp, CountUp, section heading, CTA styles and tiny SVG chart path helpers.
 * Everything degrades to a static, fully visible state under prefers-reduced-motion.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'

// --- Motion preferences ---------------------------------------------------------------

const RM_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeRM(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(RM_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

function getRM(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(RM_QUERY).matches
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeRM, getRM, () => false)
}

/**
 * True once (or while, with once = false) the element is on screen.
 * Always true when reduced motion is preferred or IntersectionObserver is missing,
 * so content is never left hidden.
 */
export function useInView<T extends Element>(
  ref: RefObject<T | null>,
  { once = true, rootMargin = '0px 0px -12% 0px', threshold = 0.15 }: { once?: boolean; rootMargin?: string; threshold?: number } = {},
): boolean {
  const reduced = useReducedMotion()
  const unsupported = typeof window === 'undefined' || !('IntersectionObserver' in window)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || reduced || unsupported) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true)
          if (once) io.disconnect()
        } else if (!once) {
          setSeen(false)
        }
      },
      { rootMargin, threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref, once, rootMargin, threshold, reduced, unsupported])

  return reduced || unsupported || seen
}

/** Whether a section is near the viewport; used to pause its loops when off-screen. */
export function useOnScreen<T extends Element>(ref: RefObject<T | null>): boolean {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: '120px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return on
}

// --- FadeUp ---------------------------------------------------------------------------

/** Fade + lift 12px, 600ms ease-out, the first time it scrolls into view. */
export function FadeUp({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const shown = useInView(ref)
  return (
    <div ref={ref} className={`lp-fade ${shown ? 'is-in' : ''} ${className}`} style={{ transitionDelay: shown ? `${delay}ms` : undefined }}>
      {children}
    </div>
  )
}

// --- CountUp --------------------------------------------------------------------------

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

/** Animates a number from `from` to `to` (rAF) once `start` is true. */
export function useCountUp(to: number, start: boolean, { from = 0, duration = 1400 } = {}): number {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(from)

  useEffect(() => {
    if (!start || reduced) return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration)
      setValue(from + (to - from) * easeOut(t))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, from, start, duration, reduced])

  return reduced ? to : start ? value : from
}

export function CountUp({
  to,
  decimals = 0,
  prefix = '',
  suffix = '',
  start,
  duration,
}: {
  to: number
  decimals?: number
  prefix?: string
  suffix?: string
  start: boolean
  duration?: number
}) {
  const v = useCountUp(to, start, { duration })
  return (
    <span className="tabular-nums">
      {prefix}
      {v.toFixed(decimals)}
      {suffix}
    </span>
  )
}

// --- Section heading & CTAs -----------------------------------------------------------

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`eyebrow ${className}`}>{children}</p>
}

export function SectionHead({
  eyebrow,
  title,
  children,
  align = 'left',
  id,
}: {
  eyebrow: string
  title: ReactNode
  children?: ReactNode
  align?: 'left' | 'center'
  id?: string
}) {
  return (
    <FadeUp className={align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl'}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 id={id} className="mt-4 font-display text-[2.4rem] leading-[1.04] font-medium tracking-[-0.01em] text-ink sm:text-[3.3rem]">
        {title}
      </h2>
      {children && <p className="mt-5 text-[1rem] leading-relaxed text-ink-muted">{children}</p>}
    </FadeUp>
  )
}

/** Pill CTA classes. primary = accent fill; ghost = hairline outline. */
export function cta(kind: 'primary' | 'ghost', size: 'sm' | 'md' = 'md'): string {
  const base = 'inline-flex items-center justify-center gap-2 rounded-full tracking-wide transition-[background-color,border-color,transform] duration-300'
  const dims = size === 'sm' ? 'h-10 px-4 text-[0.8rem]' : 'h-12 px-6 text-sm'
  const look =
    kind === 'primary'
      ? 'bg-accent-soft font-semibold text-canvas shadow-soft hover:-translate-y-px hover:bg-ink'
      : 'border border-line font-medium text-ink hover:border-accent-soft'
  return `${base} ${dims} ${look}`
}

export const CONTAINER = 'mx-auto w-full max-w-[1200px] px-4 sm:px-8 lg:px-10'

// --- SVG chart helpers ----------------------------------------------------------------

export interface ChartBox {
  w: number
  h: number
  max: number
  min?: number
  pad?: number
}

function scaler(n: number, { w, h, max, min = 0, pad = 2 }: ChartBox) {
  const x = (i: number) => pad + (i / Math.max(1, n - 1)) * (w - pad * 2)
  const y = (v: number) => pad + (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min || 1)) * (h - pad * 2)
  return { x, y }
}

/** Polyline path; null values break the line. */
export function linePath(values: (number | null)[], box: ChartBox): string {
  const { x, y } = scaler(values.length, box)
  let d = ''
  let pen = false
  values.forEach((v, i) => {
    if (v == null) {
      pen = false
      return
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    pen = true
  })
  return d
}

/** Closed band between lower and upper series. */
export function bandPath(lower: number[], upper: number[], box: ChartBox): string {
  const n = Math.min(lower.length, upper.length)
  if (n === 0) return ''
  const { x, y } = scaler(n, box)
  let d = `M${x(0).toFixed(1)} ${y(upper[0]).toFixed(1)}`
  for (let i = 1; i < n; i++) d += `L${x(i).toFixed(1)} ${y(upper[i]).toFixed(1)}`
  for (let i = n - 1; i >= 0; i--) d += `L${x(i).toFixed(1)} ${y(lower[i]).toFixed(1)}`
  return `${d}Z`
}

export function yOf(v: number, box: ChartBox): number {
  return scaler(2, box).y(v)
}

const monthFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', month: 'short', year: 'numeric' })
/** "Dec 2025" */
export function formatMonthYear(d: string): string {
  return monthFmt.format(new Date(d))
}
