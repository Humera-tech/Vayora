/**
 * In-app notifications: the browser Notification API (no service worker) with an in-app
 * toast fallback when notifications are unsupported or blocked.
 *
 * - Preference ("notifications on") is per browser, in localStorage.
 * - notify() shows an OS notification when allowed, otherwise a toast. Clicking either
 *   focuses the tab and navigates to `path` (via the navigator registered by the shell).
 * - Small localStorage-backed stores remember what was already shown (alert ids,
 *   complaint statuses, GRAP stage) so nothing is announced twice.
 */

const PREF_KEY = 'vayora-notify'
const TOAST_MS = 6000

export type NotifyPermission = NotificationPermission | 'unsupported'

// --- tiny external store (pref + permission + toasts) ---------------------------------

export interface Toast {
  id: number
  title: string
  body: string
  path?: string
}

interface State {
  enabled: boolean
  permission: NotifyPermission
  toasts: Toast[]
}

const listeners = new Set<() => void>()
let state: State = { enabled: readPref(), permission: currentPermission(), toasts: [] }
let nextToastId = 1
let navigator_: ((path: string) => void) | null = null

function emit(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function getState(): State {
  return state
}

// --- preference & permission -------------------------------------------------------------

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === '1'
  } catch {
    return false
  }
}

export function supported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

function currentPermission(): NotifyPermission {
  return supported() ? Notification.permission : 'unsupported'
}

/** Turn notifications on (asking for permission) or off. Returns the resulting permission. */
export async function setEnabled(on: boolean): Promise<NotifyPermission> {
  try {
    localStorage.setItem(PREF_KEY, on ? '1' : '0')
  } catch {
    /* preference won't persist */
  }
  let permission = currentPermission()
  if (on && permission === 'default') {
    try {
      permission = await Notification.requestPermission()
    } catch {
      permission = currentPermission()
    }
  }
  emit({ enabled: on, permission })
  return permission
}

/** The shell registers react-router's navigate here so clicks can open a page. */
export function setNavigator(fn: ((path: string) => void) | null) {
  navigator_ = fn
}

function open(path?: string) {
  try {
    window.focus()
  } catch {
    /* ignore */
  }
  if (path && navigator_) navigator_(path)
}

// --- show -------------------------------------------------------------------------------------

export interface NotifyInput {
  title: string
  body: string
  /** In-app route to open on click, e.g. "/app/alerts". */
  path?: string
  /** Same tag replaces an earlier OS notification instead of stacking. */
  tag?: string
}

/** Show now, regardless of the preference (used by the watchers after checking it, and by the test button). */
export function show({ title, body, path, tag }: NotifyInput): 'system' | 'toast' {
  if (currentPermission() === 'granted') {
    try {
      const n = new Notification(title, { body, tag, icon: '/favicon.svg' })
      n.onclick = () => {
        open(path)
        n.close()
      }
      return 'system'
    } catch {
      /* some browsers throw outside a service worker (e.g. Android Chrome): fall back */
    }
  }
  pushToast({ title, body, path })
  return 'toast'
}

/** Show only if the user turned notifications on. */
export function notify(input: NotifyInput): void {
  if (state.enabled) show(input)
}

export function pushToast(t: Omit<Toast, 'id'>) {
  const toast = { ...t, id: nextToastId++ }
  emit({ toasts: [...state.toasts, toast].slice(-4) })
  window.setTimeout(() => dismissToast(toast.id), TOAST_MS)
}

export function dismissToast(id: number) {
  if (state.toasts.some((t) => t.id === id)) emit({ toasts: state.toasts.filter((t) => t.id !== id) })
}

export function openToast(t: Toast) {
  dismissToast(t.id)
  open(t.path)
}

// --- "already shown" memory --------------------------------------------------------------------

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked: worst case something is announced again */
  }
}
