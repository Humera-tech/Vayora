/** Where to go after sign-in: the in-app path saved by ProtectedRoute, else /app. Never an absolute URL. */
export function postLoginPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/app'
}
