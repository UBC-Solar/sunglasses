import { useSyncExternalStore } from 'react'
import { disconnectStream, onEventSelected, startEventPolling, stopEventPolling } from './api'
import { getSnapshot, getState, setActiveFields, setError, setSourceStatus, subscribe } from './store'
import type { ErrorKind, TelemetryState } from './types'

// Subscribe to the singleton store. Re-renders once per data emit.
function useTelemetry(): TelemetryState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useSourceStatus(): TelemetryState['sourceStatus'] {
  return useTelemetry().sourceStatus
}

// On launch, start polling Sunbeam for events (retries until it answers).
function boot() {
  setSourceStatus('connecting')
  startEventPolling()
}

// Record an error that isn't about Sunbeam (a crashed tab, an uncaught error,
// the map) so ErrorBar shows it. Pass alreadyLogged when the browser or React
// has printed it to the console already.
function reportAppError(message: string, { alreadyLogged = false } = {}) {
  if (!alreadyLogged) console.error('[app]', message)
  setError('app', message)
}

function dismissError(kind: ErrorKind) {
  setError(kind, null)
}

function shutdown() {
  stopEventPolling()
  disconnectStream()
}

// The public API for everything outside telemetry/. Components import from
// here only; they never reach into store.ts/api.ts directly.
export {
  boot,
  dismissError,
  getState,
  onEventSelected,
  reportAppError,
  setActiveFields,
  shutdown,
  useSourceStatus,
  useTelemetry,
}
