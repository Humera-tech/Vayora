/**
 * Signup — name, email, password, confirm.
 * Rules: password ≥ 8 chars with at least one letter and one number; passwords must match.
 * Phase 1: UI only. Submission goes through pendingBackend() until the auth API exists (Phase 2).
 */
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import AuthCard from '../../components/auth/AuthCard'
import TextField from '../../components/auth/TextField'
import PasswordField from '../../components/auth/PasswordField'
import PasswordRulesHint from '../../components/auth/PasswordRulesHint'
import FormAlert from '../../components/auth/FormAlert'
import Button from '../../components/common/Button'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { validateConfirm, validateEmail, validateName, validatePassword } from '../../utils/validation'
import { pendingBackend } from '../../utils/pendingBackend'

type Field = 'name' | 'email' | 'password' | 'confirm'
type Errors = Partial<Record<Field, string | null>>

export default function Signup() {
  const [values, setValues] = useState<Record<Field, string>>({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const { submitting, run } = useSubmitGuard()

  function update(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: null }))
    // Changing the password can fix (or break) the confirmation match.
    if (field === 'password' && errors.confirm) setErrors((e) => ({ ...e, confirm: null }))
  }

  function validate(): Errors {
    return {
      name: validateName(values.name),
      email: validateEmail(values.email),
      password: validatePassword(values.password),
      confirm: validateConfirm(values.password, values.confirm),
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)
    const next = validate()
    setErrors(next)
    if (Object.values(next).some(Boolean)) return

    void run(async () => {
      try {
        // Phase 2: await signup({ name: values.name.trim(), email: values.email.trim(), password: values.password })
        await pendingBackend()
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      }
    })
  }

  const confirmMatches = values.confirm.length > 0 && values.confirm === values.password

  return (
    <AuthCard
      eyebrow="Create account"
      title="Join Vayora"
      subtitle="Personal forecasts and early alerts for the air you breathe."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-ink underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {formError && <FormAlert>{formError}</FormAlert>}

      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <TextField
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Your name"
          value={values.name}
          onChange={(e) => update('name', e.target.value)}
          error={errors.name}
          disabled={submitting}
          autoFocus
        />

        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={values.email}
          onChange={(e) => update('email', e.target.value)}
          error={errors.email}
          disabled={submitting}
        />

        <PasswordField
          label="Password"
          name="new-password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={values.password}
          onChange={(e) => update('password', e.target.value)}
          error={errors.password}
          disabled={submitting}
          hint={<PasswordRulesHint password={values.password} />}
        />

        <PasswordField
          label="Confirm password"
          name="confirm-password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          value={values.confirm}
          onChange={(e) => update('confirm', e.target.value)}
          error={errors.confirm}
          disabled={submitting}
          hint={confirmMatches ? <p className="text-xs text-success">Passwords match</p> : undefined}
        />

        <Button type="submit" fullWidth loading={submitting} loadingText="Creating account…" className="mt-2">
          Create account
        </Button>
      </form>
    </AuthCard>
  )
}
