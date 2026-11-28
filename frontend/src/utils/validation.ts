/** Client-side form validation. The backend re-validates everything (Phase 2). */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateEmail(email: string): string | null {
  const v = email.trim()
  if (!v) return 'Email is required.'
  if (!EMAIL_RE.test(v)) return 'Enter a valid email address.'
  return null
}

export function validateName(name: string): string | null {
  const v = name.trim()
  if (!v) return 'Name is required.'
  if (v.length < 2) return 'Name must be at least 2 characters.'
  if (v.length > 80) return 'Name must be 80 characters or fewer.'
  return null
}

export interface PasswordRules {
  length: boolean
  letter: boolean
  number: boolean
}

export function checkPasswordRules(password: string): PasswordRules {
  return {
    length: password.length >= 8,
    letter: /[A-Za-z]/.test(password),
    number: /\d/.test(password),
  }
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required.'
  const r = checkPasswordRules(password)
  if (!r.length) return 'Password must be at least 8 characters.'
  if (!r.letter || !r.number) return 'Password must include a letter and a number.'
  return null
}

export function validateConfirm(password: string, confirm: string): string | null {
  if (!confirm) return 'Please confirm your password.'
  if (password !== confirm) return 'Passwords do not match.'
  return null
}
