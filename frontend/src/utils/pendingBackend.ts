/**
 * Phase 1 placeholder for auth requests. It does NOT pretend to authenticate:
 * it waits briefly (so loading states are visible) and then reports that the
 * backend isn't connected. Phase 2 replaces every call site with real API calls.
 */
export class BackendNotConnectedError extends Error {
  constructor() {
    super('Authentication service is not connected yet. It arrives in the next phase.')
    this.name = 'BackendNotConnectedError'
  }
}

export function pendingBackend(delayMs = 900): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new BackendNotConnectedError()), delayMs))
}

export function simulateLatency(delayMs = 900): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delayMs))
}
