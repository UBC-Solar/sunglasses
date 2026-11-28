export interface SignalDef {
  // Local name — the one name used everywhere in the app (history/latest/
  // activeFields keys, tab lookups, CSV headers). Equals the Sunbeam name
  // unless SIGNAL_ALIASES lists that Sunbeam name as an alias.
  localName: string
  // The name Sunbeam itself uses. Only api.ts reads it: to subscribe to the
  // stream and to translate incoming batches to local names.
  sunbeamName: string
  stage: string
  label: string
  unit: string
  color: string
  decimals: number
  yMin: number
  yMax: number
  help: string
}

export interface StageDef {
  id: string
  label: string
  color: string
}

export interface Point {
  t: number
  v: number
}

export interface GpsPoint {
  t: number
  lat: number
  lon: number
}

export interface Latest {
  value: number | null
  prev: number | null
}

// Connection state of the Sunbeam data pipeline.
export type SourceStatus = 'standby' | 'connecting' | 'live'

// What failed. Clearing rules:
//   connection — GET /events failed. Clears when a poll succeeds.
//   stream     — the SSE data stream failed or sent a bad message. Clears when data flows again.
//   event      — an event switch failed, or the selected event vanished. Clears on a successful switch.
//   data       — out-of-order samples. Clears on an event switch.
//   app        — anything else: a render crash, an uncaught error, the map. Dismissed by hand.
export type ErrorKind = 'connection' | 'stream' | 'event' | 'data' | 'app'

export interface TelemetryState {
  signals: SignalDef[]
  stages: StageDef[]
  events: ApiEvent[]
  history: Record<string, Point[]>
  latest: Record<string, Latest>
  gpsHistory: GpsPoint[]
  activeFields: string[]
  sourceStatus: SourceStatus
  selectedEvent: string | null
  // Every active error, one message per kind (null = none). Each is also
  // logged with console.error where it happens; ErrorBar shows them all.
  errors: Record<ErrorKind, string | null>
  // Monotonic counter bumped once per emit cycle (coalesced pushes). React
  // components use it as a dependency when they must recompute derived data on
  // every telemetry update — e.g. the lap analysis tab's lap map, which has to
  // pick up laps as they complete live.
  dataVersion: number
  // Timestamp (ms epoch) of the newest sample received for the current event;
  // null until the first one arrives. This is the app's "now": live windows
  // end here rather than at the wall clock, so they track the data itself.
  latestMs: number | null
}

export interface ApiEvent {
  name: string
  status: string
}

export interface ApiSignal {
  name: string
  source?: string
  unit?: string
}

export interface StreamBatch {
  // Every subscribed signal is always present (empty arrays if nothing new).
  // When present, the 'lat'/'lon' keys are GPS coordinates, not signals — they
  // are routed to GPS history by api.ts.
  [field: string]: { timestamps: number[]; values: number[] }
}

export interface StreamGps {
  timestamps: number[]
  lat: number[]
  lon: number[]
}
