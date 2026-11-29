/**
 * Sos (/app/sos) — trusted contacts (list, add, edit, delete; max 5) and SOS history.
 * The SOS itself is the floating button in the bottom-right corner of every app page.
 */
import { useCallback, useEffect, useState } from 'react'
import Button from '../../components/common/Button'
import Skeleton from '../../components/common/Skeleton'
import AqiBadge from '../../components/common/AqiBadge'
import ContactForm from '../../components/sos/ContactForm'
import { createContact, deleteContact, getContacts, getSosHistory, updateContact, type ContactInput } from '../../api/sos'
import { getApiErrorMessage } from '../../api/client'
import { useApiResource } from '../../hooks/useApiResource'
import type { SosHistoryItem, TrustedContact } from '../../types'
import { formatDateTime } from '../../utils/formatters'
import { MAX_CONTACTS, SOS_SENT_EVENT, formatPhone } from '../../utils/sos'

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-4 text-sm">
      <p className="text-ink">{message}</p>
      <button type="button" onClick={onRetry} className="mt-2 cursor-pointer font-medium text-ink underline underline-offset-4">
        Try again
      </button>
    </div>
  )
}

// --- Contacts ------------------------------------------------------------------

function ContactRow({ contact, onEdit, onDeleted }: { contact: TrustedContact; onEdit: () => void; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setDeleting(true)
    setError(null)
    try {
      await deleteContact(contact.id)
      onDeleted()
    } catch (err) {
      setError(getApiErrorMessage(err, "Couldn't delete the contact."))
      setDeleting(false)
    }
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">
          {contact.name}
          {contact.relation && <span className="font-normal text-ink-muted"> · {contact.relation}</span>}
        </p>
        <p className="mt-0.5 text-sm text-ink-muted tabular-nums">{formatPhone(contact.phone)}</p>
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      </div>
      {confirming ? (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-ink-muted">Delete {contact.name}?</span>
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={deleting} className="h-9! px-3!">
            Keep
          </Button>
          <Button onClick={remove} loading={deleting} loadingText="Deleting…" className="h-9! px-3!">
            Delete
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onEdit} className="h-9! px-3!">
            Edit
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(true)} className="h-9! px-3!">
            Delete
          </Button>
        </div>
      )}
    </li>
  )
}

function ContactsSection() {
  const load = useCallback((signal: AbortSignal) => getContacts(signal), [])
  const { data, error, loading, reload } = useApiResource('sos-contacts', load)
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const contacts = data ?? []
  const full = contacts.length >= MAX_CONTACTS

  async function add(input: ContactInput) {
    await createContact(input)
    setEditing(null)
    reload()
  }

  async function save(id: number, input: ContactInput) {
    await updateContact(id, input)
    setEditing(null)
    reload()
  }

  return (
    <section aria-labelledby="contacts-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="contacts-heading" className="font-display text-[1.75rem] leading-tight font-medium text-ink">
            Trusted contacts
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Up to {MAX_CONTACTS} people who get your SOS. {data ? `${contacts.length} of ${MAX_CONTACTS} added.` : ''}
          </p>
        </div>
        {editing !== 'new' && !loading && !error && (
          <Button onClick={() => setEditing('new')} disabled={full} className="h-10! px-4!" title={full ? `You can add up to ${MAX_CONTACTS} contacts` : undefined}>
            Add contact
          </Button>
        )}
      </div>

      {editing === 'new' && (
        <div className="mb-4">
          <ContactForm onSubmit={add} onCancel={() => setEditing(null)} />
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : error ? (
        <SectionError message={`We couldn't load your contacts. ${error}`} onRetry={reload} />
      ) : contacts.length === 0 && editing !== 'new' ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center">
          <p className="font-display text-2xl text-ink">No trusted contacts yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
            Add someone who should hear from you in an emergency. SOS won't work until you do.
          </p>
          <Button onClick={() => setEditing('new')} className="mt-5 h-10! px-5!">
            Add your first contact
          </Button>
        </div>
      ) : (
        contacts.length > 0 && (
          <ul className="divide-y divide-line/50 rounded-2xl border border-line/70 bg-base/40 shadow-soft">
            {contacts.map((c) =>
              editing === c.id ? (
                <li key={c.id} className="p-3">
                  <ContactForm initial={c} onSubmit={(input) => save(c.id, input)} onCancel={() => setEditing(null)} />
                </li>
              ) : (
                <ContactRow key={c.id} contact={c} onEdit={() => setEditing(c.id)} onDeleted={reload} />
              ),
            )}
          </ul>
        )
      )}
      {full && <p className="mt-3 text-xs text-ink-muted">You've reached the limit of {MAX_CONTACTS} contacts. Remove one to add another.</p>}
    </section>
  )
}

// --- History -------------------------------------------------------------------

function HistoryRow({ item }: { item: SosHistoryItem }) {
  const located = item.lat != null && item.lon != null
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">{formatDateTime(item.created_at)} IST</p>
        <span
          className={[
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs',
            item.status === 'sent' ? 'border-success/50 text-ink' : 'border-line text-ink-muted',
          ].join(' ')}
        >
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${item.status === 'sent' ? 'bg-success' : 'bg-ink-muted'}`} />
          {item.status === 'sent' ? 'Sent' : 'Prepared · WhatsApp / SMS'}
        </span>
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        {located ? (
          <a
            href={`https://maps.google.com/?q=${item.lat},${item.lon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-ink"
          >
            Location{item.accuracy_m != null ? ` (±${Math.round(item.accuracy_m)} m)` : ''}
          </a>
        ) : (
          <span>No location</span>
        )}
        {item.nearest_station && <span>· near {item.nearest_station.name}</span>}
        {item.aqi != null && <AqiBadge aqi={item.aqi} size="sm" />}
      </p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs text-ink-muted hover:text-ink">Message</summary>
        <p className="mt-2 rounded-xl border border-line/60 bg-canvas/40 px-3 py-2 text-sm leading-relaxed text-ink">{item.message}</p>
      </details>
    </li>
  )
}

function HistorySection() {
  const load = useCallback((signal: AbortSignal) => getSosHistory(signal), [])
  const { data, error, loading, reload } = useApiResource('sos-history', load)

  // Refresh when the floating SOS button sends an alert while this page is open.
  useEffect(() => {
    window.addEventListener(SOS_SENT_EVENT, reload)
    return () => window.removeEventListener(SOS_SENT_EVENT, reload)
  }, [reload])

  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading" className="mb-4 font-display text-[1.75rem] leading-tight font-medium text-ink">
        SOS history
      </h2>
      {loading ? (
        <Skeleton className="h-28 rounded-2xl" />
      ) : error ? (
        <SectionError message={`We couldn't load your SOS history. ${error}`} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-6 py-8 text-center text-sm text-ink-muted">
          No SOS alerts yet. We hope it stays that way.
        </p>
      ) : (
        <ul className="divide-y divide-line/50 rounded-2xl border border-line/70 bg-base/40 shadow-soft">
          {data.map((item) => (
            <HistoryRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </section>
  )
}

// --- Page ----------------------------------------------------------------------

export default function Sos() {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="animate-fade-up">
        <p className="eyebrow">Safety</p>
        <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">SOS &amp; contacts</h1>
        <div className="mt-4 flex gap-3 rounded-2xl border border-sos/30 bg-sos/5 px-5 py-4 text-sm leading-relaxed text-ink">
          <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sos" />
          <p>
            <strong className="font-semibold">Press and hold the red SOS button for 3 seconds.</strong> Vayora prepares a message
            with your location and nearby air quality, with one-tap WhatsApp and SMS buttons for each trusted contact. Messages
            are sent from your own phone. In immediate danger, call{' '}
            <a href="tel:112" className="font-semibold underline underline-offset-2">112</a>.
          </p>
        </div>
      </div>

      <div className="mt-10 space-y-12">
        <ContactsSection />
        <HistorySection />
      </div>
    </main>
  )
}
