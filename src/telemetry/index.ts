import { useSyncExternalStore } from 'react'
import { disconnectStream, loadEvents, onEventSelected } from './api'
import { getSnapshot, getState, setActiveFields, setSourceStatus, subscribe } from './store'
import type { ApiEvent, TelemetryState } from './types'

// Subscribe to the singleton store. Re-renders once per data emit.
function useTelemetry(): TelemetryState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useEvents(): ApiEvent[] {
  return useTelemetry().events
}

function useSourceStatus(): TelemetryState['sourceStatus'] {
  return useTelemetry().sourceStatus
}

// On launch, search for and connect to the Sunbeam data pipeline.
function boot() {
  setSourceStatus('connecting')
  loadEvents()
}

function shutdown() {
  disconnectStream()
}

// The public API for everything outside telemetry/. Components import from
// here only; they never reach into store.ts/api.ts directly.
export {
  boot,
  getState,
  onEventSelected,
  setActiveFields,
  shutdown,
  useEvents,
  useSourceStatus,
  useTelemetry,
}
