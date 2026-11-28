/** PasswordRulesHint — live checklist for the signup password rules. */
import { checkPasswordRules } from '../../utils/validation'

export default function PasswordRulesHint({ password }: { password: string }) {
  const r = checkPasswordRules(password)
  const items: [boolean, string][] = [
    [r.length, '8+ characters'],
    [r.letter, 'A letter'],
    [r.number, 'A number'],
  ]
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Password requirements">
      {items.map(([ok, text]) => (
        <li key={text} className={`flex items-center gap-1.5 transition-colors ${ok ? 'text-success' : 'text-ink-muted'}`}>
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-success' : 'border border-line'}`} />
          {text}
          <span className="sr-only">{ok ? '(met)' : '(not met)'}</span>
        </li>
      ))}
    </ul>
  )
}
