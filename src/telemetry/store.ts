import { GPS_TELEPORT_THRESHOLD_M, MAX_MS } from './constants'
import type { ApiEvent, SignalDef, SourceStatus, StageDef, TelemetryState } from './types'

// ─── STATE ───────────────────────────────────────────────────────────────────
const state: TelemetryState = {
  signals: [],
  stages: [],
  events: [],
  history: {},
  latest: {},
  gpsHistory: [],
  activeFields: [],
  sourceStatus: 'standby',
  selectedEvent: null,
  dataVersion: 0,
  nowMs: Date.now(),
}

// ─── SUBSCRIPTION ────────────────────────────────────────────────────────────
// Mutations write into `state`; `scheduleEmit` coalesces notifications to a
// microtask so a 38-signal tick produces exactly one React re-render. Each emit
// cycle bumps dataVersion so derived-data hooks can react to data arrival.
let snapshot: TelemetryState = { ...state }
const listeners = new Set<() => void>()
let emitScheduled = false

function bumpVersion() {
  state.dataVersion++
  state.nowMs = Date.now()
}

function scheduleEmit() {
  if (emitScheduled) return
  emitScheduled = true
  bumpVersion()
  queueMicrotask(() => {
    emitScheduled = false
    snapshot = { ...state }
    listeners.forEach(l => l())
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// Stable between emits — safe for useSyncExternalStore.
function getSnapshot(): TelemetryState {
  return snapshot
}

// Direct read access for imperative renderers (canvas draw loops), which do
// not subscribe. Returns the live mutable state.
function getState(): TelemetryState {
  return state
}

// ─── DATA PIPELINE ───────────────────────────────────────────────────────────
function push(field: string, t: number, v: number) {
  const h = state.history[field]
  if (!h) return
  if (h.length && t <= h[h.length - 1].t) {
    console.warn(`[push] non-increasing timestamp for "${field}": ${t} <= ${h[h.length - 1].t}, correcting to ${h[h.length - 1].t + 1}`)
    t = h[h.length - 1].t + 1
  }
  h.push({ t, v })
  // Keep the last MAX_MS of data, measured from this (newest) sample rather
  // than the clock — so data from a past event isn't dropped on arrival.
  const cut = t - MAX_MS
  while (h.length && h[0].t < cut) h.shift()

  const lat_ = state.latest[field]
  if (lat_) { lat_.prev = lat_.value; lat_.value = v }
  scheduleEmit()
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const toRad = (x: number) => x * Math.PI / 180
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// GPS points flow to gpsHistory, consumed by the map tab (live marker + trace).
function pushGPS(t: number, lat: number, lon: number) {
  const gps = state.gpsHistory
  const prev = gps[gps.length - 1]
  if (prev && haversineMeters(prev.lat, prev.lon, lat, lon) > GPS_TELEPORT_THRESHOLD_M) {
    // Car teleported — wipe history and start fresh from new position
    gps.length = 0
  }
  if (gps.length && t <= gps[gps.length - 1].t) {
    console.warn(`[pushGPS] non-increasing timestamp: ${t} <= ${gps[gps.length - 1].t}, correcting to ${gps[gps.length - 1].t + 1}`)
    t = gps[gps.length - 1].t + 1
  }
  gps.push({ t, lat, lon })
  const cut = t - MAX_MS // newest sample, not the clock (see push)
  while (gps.length && gps[0].t < cut) gps.shift()
  scheduleEmit()
}

function replaceSignals(newSignals: SignalDef[], newStages: StageDef[]) {
  state.signals = newSignals
  state.stages = newStages

  // Start the new event clean: nothing from the previous event's data, GPS
  // trace, or plot selection carries over.
  state.history = {}
  state.latest = {}
  state.signals.forEach(m => {
    state.history[m.localName] = []
    state.latest[m.localName] = { value: null, prev: null }
  })
  state.gpsHistory = []
  state.activeFields = state.activeFields.filter(f => f in state.history)
  scheduleEmit()
}

// ─── CONNECTION STATE ─────────────────────────────────────────────────────────
function setSourceStatus(status: SourceStatus) {
  state.sourceStatus = status
  scheduleEmit()
}

function setSelectedEvent(eventName: string) {
  state.selectedEvent = eventName
  scheduleEmit()
}

function setEvents(events: ApiEvent[]) {
  state.events = [...events]
  scheduleEmit()
}

// ─── ACTIVE FIELDS ───────────────────────────────────────────────────────────
function setActiveFields(fields: string[]) {
  state.activeFields = [...fields].sort()
  scheduleEmit()
}

export {
  getSnapshot,
  getState,
  push,
  pushGPS,
  replaceSignals,
  setActiveFields,
  setEvents,
  setSelectedEvent,
  setSourceStatus,
  subscribe,
}
