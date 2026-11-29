/** ToastHost — in-app notification fallback: Vayora-style toasts, bottom-left, auto-dismiss after 6 s. */
import { useSyncExternalStore } from 'react'
import { dismissToast, getState, openToast, subscribe } from '../../utils/notify'
import NavIcon from '../layout/NavIcon'

export default function ToastHost() {
  const { toasts } = useSyncExternalStore(subscribe, getState, getState)
  return (
    <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed bottom-4 left-4 z-[1300] flex w-[min(22rem,calc(100%-2rem))] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="glass animate-fade-up pointer-events-auto flex items-start gap-3 rounded-2xl border border-line p-4 shadow-soft"
        >
          <span className="mt-0.5 shrink-0 text-gold">
            <NavIcon name="bell" size={18} />
          </span>
          <button
            type="button"
            onClick={() => openToast(t)}
            className="min-w-0 flex-1 cursor-pointer text-left"
            disabled={!t.path}
          >
            <span className="block text-sm font-medium text-ink">{t.title}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{t.body}</span>
          </button>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:text-ink"
          >
            <NavIcon name="close" size={13} />
          </button>
        </div>
      ))}
    </div>
  )
}
