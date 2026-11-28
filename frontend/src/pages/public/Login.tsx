/**
 * Login — email + password, show/hide, remember me, forgot-password link.
 * On success: back to the page that sent the user here, or /app.
 */
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthCard from '../../components/auth/AuthCard'
import TextField from '../../components/auth/TextField'
import PasswordField from '../../components/auth/PasswordField'
import FormAlert from '../../components/auth/FormAlert'
import Button from '../../components/common/Button'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { validateEmail } from '../../utils/validation'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../api/client'
import { postLoginPath } from '../../utils/redirect'

interface Errors {
  email?: string | null
  password?: string | null
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const { submitting, run } = useSubmitGuard()
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  function validate(): Errors {
    return {
      email: validateEmail(email),
      // Login only checks presence; strength rules apply at signup.
      password: password ? null : 'Password is required.',
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)
    const next = validate()
    setErrors(next)
    if (next.email || next.password) return

    void run(async () => {
      try {
        await login(email.trim(), password, remember)
        navigate(postLoginPath(location.state), { replace: true })
      } catch (err) {
        setFormError(getApiErrorMessage(err))
      }
    })
  }

  return (
    <AuthCard
      eyebrow="Welcome back"
      title="Sign in to Vayora"
      subtitle="See tomorrow's air before you step out."
      footer={
        <>
          New to Vayora?{' '}
          <Link to="/signup" className="font-medium text-ink underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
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
            if (errors.email) setErrors((p) => ({ ...p, email: null }))
          }}
          error={errors.email}
          disabled={submitting}
          autoFocus
        />

        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            if (errors.password) setErrors((p) => ({ ...p, password: null }))
          }}
          error={errors.password}
          disabled={submitting}
          labelAside={
            <Link
              to="/forgot-password"
              className="text-xs text-ink-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              Forgot password?
            </Link>
          }
        />

        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-ink-muted select-none">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            disabled={submitting}
            className="h-4 w-4 cursor-pointer rounded border-line accent-accent"
          />
          Remember me on this device
        </label>

        <Button type="submit" fullWidth loading={submitting} loadingText="Signing in…" className="mt-2">
          Sign in
        </Button>
      </form>
    </AuthCard>
  )
}
