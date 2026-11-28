/**
 * StationPicker — searchable station combobox (type to filter by name, code or agency;
 * arrow keys + Enter to choose, Escape to close).
 */
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Station } from '../../types'
import AqiBadge from '../common/AqiBadge'

interface StationPickerProps {
  stations: Station[]
  selectedId: number | null
  onSelect: (id: number) => void
}

function matches(s: Station, q: string): boolean {
  const needle = q.trim().toLowerCase().replace(/[.\-_\s]+/g, ' ')
  if (!needle) return true
  const hay = `${s.name} ${s.code} ${s.agency}`.toLowerCase().replace(/[.\-_\s]+/g, ' ')
  return needle.split(' ').every((part) => hay.includes(part))
}

export default function StationPicker({ stations, selectedId, onSelect }: StationPickerProps) {
  const id = useId()
  const listId = `${id}-list`
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const selected = stations.find((s) => s.id === selectedId) ?? null
  const results = stations.filter((s) => matches(s, query))
  const activeIndex = Math.min(active, Math.max(0, results.length - 1))

  function openList() {
    setOpen(true)
    setQuery('')
    const idx = stations.findIndex((s) => s.id === selectedId)
    setActive(idx < 0 ? 0 : idx)
  }

  function choose(station: Station) {
    onSelect(station.id)
    setOpen(false)
    inputRef.current?.blur()
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault()
      openList()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(Math.min(activeIndex + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(Math.max(activeIndex - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const pick = results[activeIndex]
      if (pick) choose(pick)
    } else if (e.key === 'Escape') {
      setOpen(false)
      inputRef.current?.blur()
    }
  }

  return (
    <div className="relative w-full sm:w-80">
      <label htmlFor={id} className="sr-only">
        Monitoring station
      </label>
      <div className="relative">
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-muted"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[activeIndex] ? `${id}-opt-${results[activeIndex].id}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={open ? 'Search stations' : 'Choose a station'}
          value={open ? query : (selected?.name ?? '')}
          onFocus={openList}
          onClick={() => !open && openList()}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={onKeyDown}
          className={[
            'h-12 w-full rounded-xl border border-line bg-canvas/50 pr-4 pl-10 text-[0.95rem] text-ink',
            'placeholder:text-ink-muted/70 outline-none transition-colors duration-200',
            'hover:border-accent/70 focus:border-accent-soft focus:bg-canvas/70',
          ].join(' ')}
        />
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Stations"
          className="glass absolute z-30 mt-2 max-h-80 w-full overflow-auto rounded-xl border border-line p-1.5 shadow-soft"
        >
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-ink-muted">No stations match “{query.trim()}”.</li>
          ) : (
            results.map((s, i) => (
              <li
                key={s.id}
                id={`${id}-opt-${s.id}`}
                role="option"
                aria-selected={s.id === selectedId}
                // Keep focus in the input so the click lands before onBlur closes the list.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(s)}
                className={[
                  'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5',
                  i === activeIndex ? 'bg-surface/50' : '',
                ].join(' ')}
              >
                <span className="min-w-0">
                  <span className={`block truncate text-sm ${s.id === selectedId ? 'font-semibold text-ink' : 'text-ink'}`}>
                    {s.name}
                  </span>
                  <span className="block text-[0.7rem] tracking-wide text-ink-muted">{s.agency}</span>
                </span>
                <AqiBadge aqi={s.latest_aqi} size="sm" showCategory={false} />
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
