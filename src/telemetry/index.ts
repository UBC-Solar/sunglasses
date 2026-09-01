import { useSyncExternalStore } from 'react'
import {
  connectStream,
  disconnectStream,
  fetchEvents,
  fetchSignals,
  loadEvents,
  onEventSelected,
} from './api'
import {
  getSnapshot,
  getState,
  push,
  pushGPS,
  setActiveFields,
  setEvents,
  setSourceStatus,
  subscribe,
} from './store'
import type { ApiEvent, GpsPoint, Latest, SignalDef, StageDef, TelemetryState } from './types'

// ─── REACT HOOKS ─────────────────────────────────────────────────────────────
// Subscribe to the singleton store. Re-renders once per data emit.
function useTelemetry(): TelemetryState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useSignals(): SignalDef[] {
  return useTelemetry().signals
}

function useStages(): StageDef[] {
  return useTelemetry().stages
}

function useLatest(field: string): Latest {
  return useTelemetry().latest[field]
}

function useGpsHistory(): GpsPoint[] {
  return useTelemetry().gpsHistory
}

function useActiveFields(): string[] {
  return useTelemetry().activeFields
}

function useEvents(): ApiEvent[] {
  return useTelemetry().events
}

function useSourceStatus(): TelemetryState['sourceStatus'] {
  return useTelemetry().sourceStatus
}

// ─── BOOT ────────────────────────────────────────────────────────────────────
// On launch, search for and connect to the Sunbeam data pipeline.
function boot() {
  setSourceStatus('connecting')
  loadEvents()
}

function shutdown() {
  disconnectStream()
}

export {
  boot,
  connectStream,
  disconnectStream,
  fetchEvents,
  fetchSignals,
  getState,
  loadEvents,
  onEventSelected,
  push,
  pushGPS,
  setActiveFields,
  setEvents,
  setSourceStatus,
  shutdown,
  useActiveFields,
  useEvents,
  useGpsHistory,
  useLatest,
  useSignals,
  useSourceStatus,
  useStages,
  useTelemetry,
}
