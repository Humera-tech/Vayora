/**
 * ResetPassword — reached from the emailed link (/reset-password?token=...).
 * New password + confirm (same rules as signup), then a success state that leads to sign in.
 */
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthCard from '../../components/auth/AuthCard'
import PasswordField from '../../components/auth/PasswordField'
import PasswordRulesHint from '../../components/auth/PasswordRulesHint'
import FormAlert from '../../components/auth/FormAlert'
import Button from '../../components/common/Button'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { validateConfirm, validatePassword } from '../../utils/validation'
import { resetPassword } from '../../api/auth'
import { getApiErrorMessage } from '../../api/client'

interface Errors {
  password?: string | null
  confirm?: string | null
}

const backToLogin = (
  <Link to="/login" className="inline-flex items-center gap-2 font-medium text-ink underline-offset-4 hover:underline">
    <span aria-hidden="true">←</span> Back to sign in
  </Link>
)

export default function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const { submitting, run } = useSubmitGuard()

  if (!token) {
    return (
      <AuthCard eyebrow="Account recovery" title="Reset link missing" footer={backToLogin}>
        <FormAlert>This reset link is incomplete. Open the full link from your email, or request a new one.</FormAlert>
        <Link
          to="/forgot-password"
          className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-ink text-sm font-medium tracking-wide text-canvas shadow-soft transition-colors hover:bg-ink/85"
        >
          Request a new link
        </Link>
      </AuthCard>
    )
  }

  if (done) {
    return (
      <AuthCard eyebrow="All set" title="Password updated" footer={backToLogin}>
        <div className="flex flex-col items-start gap-5" role="status">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-line text-success">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
          <p className="text-sm leading-relaxed text-ink-muted">
            Your password has been changed. Sign in with your new password to continue.
          </p>
          <Button fullWidth onClick={() => navigate('/login', { replace: true })}>
            Continue to sign in
          </Button>
        </div>
      </AuthCard>
    )
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)
    const next: Errors = { password: validatePassword(password), confirm: validateConfirm(password, confirm) }
    setErrors(next)
    if (next.password || next.confirm) return

    void run(async () => {
      try {
        await resetPassword(token, password)
        setDone(true)
      } catch (err) {
        setFormError(getApiErrorMessage(err))
      }
    })
  }

  const confirmMatches = confirm.length > 0 && confirm === password

  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Choose a new password"
      subtitle="Use at least 8 characters, including a letter and a number."
      footer={backToLogin}
    >
      {formError && (
        <FormAlert>
          {formError}{' '}
          <Link to="/forgot-password" className="font-medium underline underline-offset-4">
            Request a new link
          </Link>
        </FormAlert>
      )}

      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <PasswordField
          label="New password"
          name="new-password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            // Changing the password can fix (or break) the confirmation match.
            if (errors.password || errors.confirm) setErrors({})
          }}
          error={errors.password}
          disabled={submitting}
          hint={<PasswordRulesHint password={password} />}
          autoFocus
        />

        <PasswordField
          label="Confirm new password"
          name="confirm-password"
          autoComplete="new-password"
          placeholder="Repeat your new password"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value)
            if (errors.confirm) setErrors((p) => ({ ...p, confirm: null }))
          }}
          error={errors.confirm}
          disabled={submitting}
          hint={confirmMatches ? <p className="text-xs text-success">Passwords match</p> : undefined}
        />

        <Button type="submit" fullWidth loading={submitting} loadingText="Updating password…" className="mt-2">
          Update password
        </Button>
      </form>
    </AuthCard>
  )
}
