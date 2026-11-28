/**
 * ForgotPassword — request a reset link, then show a confirmation state.
 * The confirmation copy is intentionally generic (doesn't reveal whether an account exists).
 * Calls POST /api/auth/forgot-password. In dev the backend prints the reset link to its console.
 */
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import AuthCard from '../../components/auth/AuthCard'
import TextField from '../../components/auth/TextField'
import FormAlert from '../../components/auth/FormAlert'
import Button from '../../components/common/Button'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { validateEmail } from '../../utils/validation'
import { requestPasswordReset } from '../../api/auth'
import { getApiErrorMessage } from '../../api/client'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { submitting, run } = useSubmitGuard()

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)
    const err = validateEmail(email)
    setError(err)
    if (err) return

    void run(async () => {
      try {
        await requestPasswordReset(email.trim())
        setSentTo(email.trim())
      } catch (err) {
        setFormError(getApiErrorMessage(err))
      }
    })
  }

  const backToLogin = (
    <Link to="/login" className="inline-flex items-center gap-2 font-medium text-ink underline-offset-4 hover:underline">
      <span aria-hidden="true">←</span> Back to sign in
    </Link>
  )

  if (sentTo) {
    return (
      <AuthCard eyebrow="Check your inbox" title="Reset link on its way" footer={backToLogin}>
        <div className="flex flex-col items-start gap-5" role="status">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-line text-accent-soft">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3.5 6.5 8.5 6 8.5-6" />
            </svg>
          </span>
          <p className="text-sm leading-relaxed text-ink-muted">
            If an account exists for <span className="font-medium text-ink break-all">{sentTo}</span>, you'll receive
            a link to reset your password shortly. The link expires in 30 minutes.
          </p>
          {import.meta.env.DEV && (
            <p className="rounded-lg border border-dashed border-line px-3 py-2 text-xs text-ink-muted">
              Dev note: no email is sent. If the account exists, the reset link is printed in the backend console.
            </p>
          )}
          <Button
            variant="link"
            onClick={() => {
              setSentTo(null)
            }}
          >
            Use a different email
          </Button>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Forgot your password?"
      subtitle="Enter the email you signed up with and we'll send you a reset link."
      footer={backToLogin}
    >
      {formError && <FormAlert>{formError}</FormAlert>}

      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (error) setError(null)
          }}
          error={error}
          disabled={submitting}
          autoFocus
        />

        <Button type="submit" fullWidth loading={submitting} loadingText="Sending link…" className="mt-2">
          Send reset link
        </Button>
      </form>
    </AuthCard>
  )
}
