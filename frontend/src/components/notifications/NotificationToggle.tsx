/**
 * NotificationToggle — sidebar control: a "Notifications" switch (asks for permission when
 * turned on) and "Send test notification". Shows when the browser blocks notifications,
 * in which case messages appear as in-app toasts instead.
 */
import { useState, useSyncExternalStore } from 'react'
import { getState, setEnabled, show, subscribe, supported } from '../../utils/notify'
import NavIcon from '../layout/NavIcon'

export default function NotificationToggle({ collapsed = false }: { collapsed?: boolean }) {
  const { enabled, permission } = useSyncExternalStore(subscribe, getState, getState)
  const [busy, setBusy] = useState(false)
  const fallback = !supported() || permission === 'denied'

  async function toggle() {
    setBusy(true)
    try {
      await setEnabled(!enabled)
    } finally {
      setBusy(false)
    }
  }

  function test() {
    show({
      title: 'Vayora · Test notification',
      body: 'Notifications are working. Air alerts and report updates will appear like this.',
      path: '/app/alerts',
      tag: 'vayora-test',
    })
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled}
        aria-label={enabled ? 'Turn notifications off' : 'Turn notifications on'}
        title={enabled ? 'Notifications on' : 'Notifications off'}
        className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors ${
          enabled ? 'border-accent-soft text-ink' : 'border-line text-ink-muted hover:text-ink'
        }`}
      >
        <NavIcon name="bell" size={16} />
      </button>
    )
  }

  return (
    <div className="mt-3 rounded-xl border border-line/60 bg-canvas/30 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm text-ink">
          <NavIcon name="bell" size={15} className="text-ink-muted" />
          Notifications
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Notifications"
          onClick={toggle}
          disabled={busy}
          className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${enabled ? 'border-accent-soft bg-accent-soft' : 'border-line bg-surface/50'}`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-canvas shadow-soft transition-[left] ${enabled ? 'left-[18px]' : 'left-[2px]'}`}
          />
        </button>
      </div>
      {enabled && fallback && (
        <p className="mt-1.5 text-[0.68rem] leading-snug text-ink-muted">
          {supported() ? 'Blocked by the browser' : 'Not supported here'}: shown as in-app messages instead.
        </p>
      )}
      <button type="button" onClick={test} className="mt-1.5 cursor-pointer text-[0.72rem] text-ink-muted underline-offset-4 hover:text-ink hover:underline">
        Send test notification
      </button>
    </div>
  )
}
