/**
 * CommandPalette — Ctrl/Cmd+K quick jump to pages and stations.
 * Type to filter (every word must match), ↑/↓ to move, Enter to go, Esc to close.
 * Mounted only while open, so it starts fresh each time.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useShell } from '../../hooks/useShell'
import AqiBadge from '../common/AqiBadge'
import NavIcon, { type NavIconName } from './NavIcon'
import { visibleGroups } from './navigation'
import { forecastPathFor } from '../../utils/selectedStation'

interface Entry {
  id: string
  group: 'Pages' | 'Stations'
  label: string
  hint: string
  haystack: string
  icon?: NavIconName
  aqi?: number | null
  run: () => void
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[.\-_/&]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const id = useId()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { overview, selectStation } = useShell()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
      opener?.focus?.()
    }
  }, [])

  const entries = useMemo<Entry[]>(() => {
    const pages: Entry[] = visibleGroups(user?.role === 'admin').flatMap((g) =>
      g.items.map((item) => ({
        id: `page:${item.to}`,
        group: 'Pages' as const,
        label: item.label,
        hint: g.label,
        icon: item.icon,
        haystack: normalize(`${item.label} ${g.label} ${item.keywords ?? ''}`),
        run: () => navigate(item.to),
      })),
    )
    const stations: Entry[] = (overview.data ?? []).map(({ station }) => ({
      id: `station:${station.id}`,
      group: 'Stations' as const,
      label: station.name,
      hint: `${station.agency} · open forecast`,
      aqi: station.latest_aqi,
      haystack: normalize(`${station.name} ${station.code} ${station.agency} station`),
      run: () => {
        selectStation(station.id)
        navigate(forecastPathFor(station.id))
      },
    }))
    return [...pages, ...stations]
  }, [overview.data, user?.role, navigate, selectStation])

  const results = useMemo(() => {
    const words = normalize(query).split(' ').filter(Boolean)
    return words.length ? entries.filter((e) => words.every((w) => e.haystack.includes(w))) : entries
  }, [entries, query])
  const activeIndex = Math.min(active, Math.max(0, results.length - 1))

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  function go(entry: Entry | undefined) {
    if (!entry) return
    onClose()
    entry.run()
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((activeIndex + 1) % Math.max(1, results.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((activeIndex - 1 + results.length) % Math.max(1, results.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[activeIndex])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  let lastGroup: string | null = null
  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-start justify-center px-4 pt-[12vh]">
      <div aria-hidden="true" className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search pages and stations"
        className="animate-fade-up relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-base shadow-soft"
      >
        <div className="flex items-center gap-3 border-b border-line/70 px-4">
          <NavIcon name="search" className="text-ink-muted" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={results[activeIndex] ? `${id}-${results[activeIndex].id}` : undefined}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder="Search pages and stations…"
            className="h-14 flex-1 bg-transparent text-[0.95rem] text-ink outline-none placeholder:text-ink-muted/60"
          />
          <kbd className="rounded border border-line px-1.5 py-px text-[0.65rem] text-ink-muted">Esc</kbd>
        </div>

        <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-muted">Nothing matches “{query.trim()}”.</li>}
          {results.map((e, i) => {
            const header = e.group !== lastGroup ? e.group : null
            lastGroup = e.group
            return (
              <li key={e.id} role="presentation">
                {header && (
                  <p role="presentation" className="px-3 pt-2 pb-1 text-[0.62rem] font-medium tracking-[0.26em] text-ink-muted/80 uppercase">
                    {header}
                  </p>
                )}
                <div
                  id={`${id}-${e.id}`}
                  role="option"
                  aria-selected={i === activeIndex}
                  data-index={i}
                  onMouseMove={() => i !== activeIndex && setActive(i)}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => go(e)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${i === activeIndex ? 'bg-surface/50' : ''}`}
                >
                  {e.icon ? (
                    <NavIcon name={e.icon} className="text-ink-muted" />
                  ) : (
                    <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{e.label}</span>
                    <span className="block truncate text-xs text-ink-muted">{e.hint}</span>
                  </span>
                  {e.group === 'Stations' && <AqiBadge aqi={e.aqi} size="sm" showCategory={false} />}
                  {i === activeIndex && <span aria-hidden="true" className="text-xs text-ink-muted">↵</span>}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
