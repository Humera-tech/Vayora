/**
 * ReportPollution (/app/report) — report a pollution source: type, description, one
 * photo and a location (Use my location, or tap/drag the pin). Ends on a success screen
 * with a link to My reports. The server re-checks everything (incl. the real file type).
 */
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/common/Button'
import FormAlert from '../../components/auth/FormAlert'
import TextField from '../../components/auth/TextField'
import TypeIcon from '../../components/complaints/TypeIcon'
import StatusChip from '../../components/complaints/StatusChip'
import LocationMap, { type LatLon } from '../../components/map/LocationMap'
import { createComplaint } from '../../api/complaints'
import { getApiErrorMessage } from '../../api/client'
import { useGeolocation } from '../../hooks/useGeolocation'
import { useStations } from '../../hooks/useStations'
import type { Complaint, ComplaintType } from '../../types'
import {
  ADDRESS_MAX,
  COMPLAINT_TYPES,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
  TYPE_LABEL,
} from '../../utils/complaints'
import { formatKm } from '../../utils/formatters'
import { nearest } from '../../utils/geo'

type Errors = Partial<Record<'type' | 'description' | 'photo' | 'location' | 'address', string>>

function formatBytes(n: number): string {
  return n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`
}

function Section({ step, title, children, error }: { step: number; title: string; children: ReactNode; error?: string }) {
  return (
    <fieldset className="rounded-2xl border border-line/70 bg-base/40 p-5 shadow-soft sm:p-6">
      <legend className="sr-only">{title}</legend>
      <div className="mb-4 flex items-baseline gap-3">
        <span className="font-display text-lg text-accent-soft tabular-nums">{String(step).padStart(2, '0')}</span>
        <h2 className="text-[0.95rem] font-semibold text-ink">{title}</h2>
      </div>
      {children}
      {error && (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}

// --- Success ---------------------------------------------------------------

function Success({ complaint, onAnother }: { complaint: Complaint; onAnother: () => void }) {
  return (
    <section className="animate-fade-up mx-auto max-w-xl py-10 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-success/50 bg-success/10 text-success">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </span>
      <p className="eyebrow mt-6">Report #{complaint.id}</p>
      <h1 className="mt-2 font-display text-[2.4rem] leading-tight font-medium text-ink">Thank you, it's in.</h1>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-muted">
        Your {TYPE_LABEL[complaint.type].toLowerCase()} report was received
        {complaint.nearest_station ? <> near {complaint.nearest_station.name}</> : null}. We'll update its status as it's reviewed.
      </p>
      <div className="mt-4 flex justify-center">
        <StatusChip status={complaint.status} />
      </div>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <Link
          to="/app/report/mine"
          className="inline-flex h-12 items-center justify-center rounded-xl bg-ink px-6 text-sm font-medium tracking-wide text-canvas shadow-soft transition-colors hover:bg-ink/85"
        >
          Track my reports
        </Link>
        <Button variant="ghost" onClick={onAnother}>
          Report another
        </Button>
      </div>
    </section>
  )
}

// --- Page ------------------------------------------------------------------

export default function ReportPollution() {
  const descId = useId()
  const photoInputId = useId()
  const geo = useGeolocation()
  const stations = useStations()

  const [type, setType] = useState<ComplaintType | null>(null)
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [position, setPosition] = useState<LatLon | null>(null)
  const [focus, setFocus] = useState<LatLon | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [done, setDone] = useState<Complaint | null>(null)

  // Object URL for the preview: revoked when replaced and on unmount.
  const previewRef = useRef<string | null>(null)
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
  }, [])

  const setPreviewUrl = useCallback((url: string | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = url
    setPreview(url)
  }, [])

  const near = position && stations.data ? nearest(stations.data, position.lat, position.lon) : null

  function clearError(key: keyof Errors) {
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e))
  }

  function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null
    e.target.value = '' // allow picking the same file again after removing it
    if (!file) return
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
      setErrors((x) => ({ ...x, photo: 'Please choose a JPG, PNG or WebP image.' }))
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrors((x) => ({ ...x, photo: `That photo is ${formatBytes(file.size)}. The limit is 5 MB.` }))
      return
    }
    clearError('photo')
    setPhoto(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  function removePhoto() {
    setPhoto(null)
    setPreviewUrl(null)
  }

  function placePin(pos: LatLon) {
    setPosition(pos)
    clearError('location')
  }

  async function handleUseLocation() {
    try {
      const c = await geo.request()
      const pos = { lat: c.lat, lon: c.lon }
      placePin(pos)
      setFocus(pos)
    } catch {
      /* geo.error is shown under the button */
    }
  }

  function validate(): Errors {
    const e: Errors = {}
    const text = description.trim()
    if (!type) e.type = 'Choose what kind of pollution you saw.'
    if (text.length < DESCRIPTION_MIN) e.description = `Describe what you saw in at least ${DESCRIPTION_MIN} characters.`
    if (!photo) e.photo = 'Add a photo of the source.'
    if (!position) e.location = 'Use your location or tap the map to drop a pin.'
    if (address.trim().length > ADDRESS_MAX) e.address = `Keep the address under ${ADDRESS_MAX} characters.`
    return e
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const found = validate()
    setErrors(found)
    setFormError(null)
    if (Object.values(found).some(Boolean) || !type || !photo || !position) return

    setSubmitting(true)
    setProgress(0)
    try {
      const created = await createComplaint(
        { type, description: description.trim(), lat: position.lat, lon: position.lon, address: address.trim() || undefined, photo },
        setProgress,
      )
      setDone(created)
      window.scrollTo({ top: 0 })
    } catch (err) {
      setFormError(getApiErrorMessage(err, "We couldn't send your report. Please try again."))
    } finally {
      setSubmitting(false)
    }
  }

  function reset() {
    setType(null)
    setDescription('')
    setAddress('')
    removePhoto()
    setPosition(null)
    setFocus(null)
    setErrors({})
    setFormError(null)
    setDone(null)
  }

  return (
    <>
      <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
        {done ? (
          <Success complaint={done} onAnother={reset} />
        ) : (
          <form noValidate onSubmit={handleSubmit} className="animate-fade-up space-y-6">
            <div>
              <p className="eyebrow">Report pollution</p>
              <h1 className="mt-3 font-display text-[2.4rem] leading-tight font-medium text-ink sm:text-5xl">
                What did you <span className="italic text-accent-soft">see?</span>
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                A photo and an accurate pin help the right team act quickly.
              </p>
            </div>

            {formError && <FormAlert>{formError}</FormAlert>}

            <Section step={1} title="Type of pollution" error={errors.type}>
              <div role="radiogroup" aria-label="Type of pollution" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {COMPLAINT_TYPES.map((t) => {
                  const selected = type === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setType(t.id)
                        clearError('type')
                      }}
                      className={[
                        'flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors',
                        selected
                          ? 'border-accent-soft bg-surface/40 text-ink'
                          : 'border-line bg-canvas/40 text-ink-muted hover:border-accent/70 hover:text-ink',
                      ].join(' ')}
                    >
                      <TypeIcon type={t.id} className={selected ? 'text-gold' : ''} />
                      <span className="text-sm font-medium text-ink">{t.label}</span>
                      <span className="text-[0.72rem] leading-snug text-ink-muted">{t.hint}</span>
                    </button>
                  )
                })}
              </div>
            </Section>

            <Section step={2} title="Description" error={errors.description}>
              <label htmlFor={descId} className="sr-only">
                Description
              </label>
              <textarea
                id={descId}
                value={description}
                maxLength={DESCRIPTION_MAX}
                rows={4}
                placeholder="e.g. A pile of garbage has been burning behind the market since this morning."
                onChange={(e) => {
                  setDescription(e.target.value)
                  if (e.target.value.trim().length >= DESCRIPTION_MIN) clearError('description')
                }}
                aria-invalid={errors.description ? true : undefined}
                className={[
                  'w-full resize-y rounded-xl border bg-canvas/50 px-4 py-3 text-[0.95rem] leading-relaxed text-ink',
                  'placeholder:text-ink-muted/60 outline-none transition-colors focus:border-accent-soft',
                  errors.description ? 'border-danger/80' : 'border-line hover:border-accent/70',
                ].join(' ')}
              />
              <p className="mt-1.5 text-right text-xs text-ink-muted tabular-nums">
                {description.length}/{DESCRIPTION_MAX}
              </p>
            </Section>

            <Section step={3} title="Photo" error={errors.photo}>
              {preview && photo ? (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <img src={preview} alt="Selected photo" className="h-40 w-full rounded-xl border border-line object-cover sm:w-56" />
                  <div className="text-sm">
                    <p className="break-all text-ink">{photo.name}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{formatBytes(photo.size)}</p>
                    <div className="mt-3 flex gap-2">
                      <label
                        htmlFor={photoInputId}
                        className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors hover:border-accent"
                      >
                        Replace
                      </label>
                      <Button variant="ghost" onClick={removePhoto} className="h-10! px-4!">
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor={photoInputId}
                  className={[
                    'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center transition-colors',
                    errors.photo ? 'border-danger/70' : 'border-line hover:border-accent',
                  ].join(' ')}
                >
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-ink-muted">
                    <path d="M4 8h3l2-2.5h6L17 8h3v11H4Z" />
                    <circle cx="12" cy="13" r="3.5" />
                  </svg>
                  <span className="text-sm font-medium text-ink">Add a photo</span>
                  <span className="text-xs text-ink-muted">JPG, PNG or WebP, up to 5 MB</span>
                </label>
              )}
              <input
                id={photoInputId}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhoto}
                className="sr-only"
              />
            </Section>

            <Section step={4} title="Location" error={errors.location}>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-ink-muted">
                  {position
                    ? `Pin at ${position.lat.toFixed(5)}, ${position.lon.toFixed(5)}. Drag it to fine-tune.`
                    : 'Tap the map to drop a pin, or use your location.'}
                </p>
                <Button
                  variant="ghost"
                  onClick={handleUseLocation}
                  loading={geo.status === 'locating'}
                  loadingText="Locating…"
                  className="h-10! shrink-0 px-4!"
                >
                  Use my location
                </Button>
              </div>
              <LocationMap position={position} onChange={placePin} focus={focus} className="h-72" />
              <div aria-live="polite" className="mt-2 text-xs">
                {geo.status === 'error' && geo.error ? (
                  <p className="text-danger">{geo.error}</p>
                ) : (
                  near && (
                    <p className="text-ink-muted">
                      Nearest monitoring station: {near.item.name}, {formatKm(near.km)} away.
                    </p>
                  )
                )}
              </div>
              <TextField
                label="Address or landmark (optional)"
                className="mt-4"
                value={address}
                maxLength={ADDRESS_MAX}
                placeholder="e.g. Behind Block C market, Rohini Sec-7"
                error={errors.address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </Section>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Link to="/app/report/mine" className="text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                See my reports
              </Link>
              <Button
                type="submit"
                loading={submitting}
                loadingText={progress > 0 && progress < 100 ? `Uploading ${progress}%` : 'Sending…'}
                className="sm:min-w-48"
              >
                Submit report
              </Button>
            </div>
          </form>
        )}
      </main>
    </>
  )
}
