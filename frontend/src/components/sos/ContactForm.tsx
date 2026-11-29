/** ContactForm — add or edit a trusted contact (client checks mirror the server's). */
import { useState, type FormEvent } from 'react'
import TextField from '../auth/TextField'
import FormAlert from '../auth/FormAlert'
import Button from '../common/Button'
import { getApiErrorMessage } from '../../api/client'
import type { ContactInput } from '../../api/sos'
import type { TrustedContact } from '../../types'
import { PHONE_HELP, normalizePhone } from '../../utils/sos'

interface ContactFormProps {
  initial?: TrustedContact
  onSubmit: (input: ContactInput) => Promise<void>
  onCancel: () => void
}

type Errors = Partial<Record<keyof ContactInput, string>>

export default function ContactForm({ initial, onSubmit, onCancel }: ContactFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [relation, setRelation] = useState(initial?.relation ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const next: Errors = {}
    const cleanName = name.trim().replace(/\s+/g, ' ')
    const cleanPhone = normalizePhone(phone)
    const cleanRelation = relation.trim().replace(/\s+/g, ' ')
    if (!cleanName) next.name = 'Enter a name.'
    else if (cleanName.length > 80) next.name = 'Keep the name under 80 characters.'
    if (!cleanPhone) next.phone = PHONE_HELP
    if (cleanRelation.length > 40) next.relation = 'Keep this under 40 characters.'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length || !cleanPhone) return

    setSaving(true)
    try {
      await onSubmit({
        name: cleanName,
        phone: cleanPhone,
        relation: cleanRelation || null,
      })
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Couldn't save the contact. Please try again."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="rounded-2xl border border-line bg-base/60 p-5 shadow-soft">
      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" value={name} maxLength={80} autoComplete="off" error={errors.name} onChange={(e) => setName(e.target.value)} />
        <TextField
          label="Phone (with country code)"
          type="tel"
          inputMode="tel"
          placeholder="+91 98765 43210"
          value={phone}
          error={errors.phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <TextField
          label="Relation (optional)"
          placeholder="e.g. Sister, neighbour"
          value={relation}
          maxLength={40}
          error={errors.relation}
          onChange={(e) => setRelation(e.target.value)}
        />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} className="h-10! px-4!">
          Cancel
        </Button>
        <Button type="submit" loading={saving} loadingText="Saving…" className="h-10! px-5!">
          {initial ? 'Save changes' : 'Add contact'}
        </Button>
      </div>
    </form>
  )
}
