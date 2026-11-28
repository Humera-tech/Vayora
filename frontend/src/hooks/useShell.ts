/** useShell — read the app shell context (stations overview, selected station, palette). */
import { useContext } from 'react'
import { ShellContext } from '../context/shellContext'

export function useShell() {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error('useShell must be used inside <AppLayout>')
  return ctx
}
