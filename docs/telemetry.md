# The Telemetry System

This document explains `src/telemetry/` in depth — the part of the app that
owns all the data. It deliberately contains **no React**: it's a plain
TypeScript layer that components subscribe to through hooks.

## File map

```
src/telemetry/
├── types.ts          # shared TypeScript shapes (SignalDef, Point, state…)
├── constants.ts      # API base URL, the signal manifest, stages, palette
├── store.ts          # the in-memory data store + subscription engine
├── api.ts            # the Sunbeam client (HTTP + live SSE stream)
├── signalMapping.ts  # maps app concepts → signal field names
└── index.ts          # the public API: exports hooks + actions
```

## types.ts — the vocabulary

Everything in the data layer is built from these shapes
(`src/telemetry/types.ts`):

```ts
interface SignalDef {
  field: string    // machine name, e.g. 'VehicleVelocity'
  stage: string    // group id, e.g. 'ingress'
  label: string    // human name, e.g. 'Speed'
  unit: string     // 'm/s', 'V', 'A'…
  color: string    // hex color used everywhere it's drawn
  decimals: number // how many decimal places to display
  yMin: number     // nominal plot range (lo)
  yMax: number     // nominal plot range (hi)
  help: string     // tooltip description
  transform?: (raw: number) => number  // optional unit conversion
}

interface Point { t: number; v: number }  // one sample: timestamp + value

interface Latest { value: number | null; prev: number | null }
```

And the **entire app state** is one object:

```ts
interface TelemetryState {
  signals: SignalDef[]                       // manifest
  stages: StageDef[]                         // groups
  events: ApiEvent[]                         // car events list
  history: Record<string, Point[]>           // time-series per signal
  latest: Record<string, Latest>             // last value per signal
  gpsHistory: GpsPoint[]                     // GPS trace
  activeFields: string[]                     // signals plotted on Data tab
  sourceStatus: 'standby' | 'connecting' | 'live'
  selectedEvent: string | null               // chosen car event
  dataVersion: number                        // bumped on every emit cycle
  nowMs: number                              // latest emit time
}
```

**Key idea:** there is one `state` object, living in `store.ts`, shared by the
whole app. Components never hold copies of telemetry data — they read from this
single object.

## constants.ts — the field→key bridge

`FIELD_KEY` (`src/telemetry/constants.ts`) maps every Sunbeam field the car
reports onto a stable concept key. On launch, the app connects to Sunbeam and
**adopts** the car event's live manifest (via `replaceSignals`). Every adopted
signal gets:

- `label` = the dynamic name/unit the car reports (nothing hardcoded here),
- `key` = `FIELD_KEY[field]` if known, otherwise the lowercased field name.

Regenerate `FIELD_KEY` from the live manifest with `npm run fetch-signals`
(see `scripts/fetch-signals.mjs`) whenever the car's signal list changes. It
preserves your existing key choices and auto-keys any new fields for review.

`PALETTE` is the color cycle used when adopting car signals dynamically.
`MAX_MS` (1 hour) is how much history is kept before trimming.
`GPS_TELEPORT_THRESHOLD_M` (1000 m) resets the GPS trace if the car jumps
farther than that.

## store.ts — the heart

`store.ts` is a tiny hand-rolled state manager. Three responsibilities:

### 1. Own the state

```ts
const state: TelemetryState = { … }   // module-level singleton
```

Mutations are the exported functions: `push`, `pushGPS`, `setActiveFields`,
`replaceSignals`, etc. They all write into `state` and then notify listeners.

### 2. Notify React (the subscription engine)

React needs to know when `state` changes. The store keeps a set of listeners
and notifies them:

```ts
const listeners = new Set<() => void>()

function scheduleEmit() {
  if (emitScheduled) return
  emitScheduled = true
  bumpVersion()
  queueMicrotask(() => {
    emitScheduled = false
    snapshot = { ...state }   // new snapshot object
    listeners.forEach(l => l())
  })
}
```

Two clever details:

- **Coalescing.** A Sunbeam `data` batch (or a backfilled history) pushes many
  signals, each calling `scheduleEmit`. Instead of one React re-render per
  push, the first call schedules a microtask; all of them land before it runs,
  so React re-renders **once per batch**.
- **Snapshot semantics.** `snapshot` is a *copy* of `state`, replaced only on
  emit. Between emits it stays the same object, which is exactly what React's
  `useSyncExternalStore` requires (see [react_patterns.md](react_patterns.md)).

### 3. The data pipeline

`push(field, t, raw)` (`src/telemetry/store.ts:74`) is the main write path:

1. Look up the signal in the manifest; apply its `transform` if any.
2. Append `{ t, v }` to that signal's `history` array.
3. Trim anything older than `now - MAX_MS` (1-hour rolling window).
4. Update `latest[field]` (`prev` becomes old value, `value` the new one).
5. Call `scheduleEmit()`.

`pushGPS(t, lat, lon)` does the same for GPS points, with an extra check: if the
new point is more than `GPS_TELEPORT_THRESHOLD_M` from the previous one, the
trace is wiped and restarted (the car teleported / reconnected).

There's also `getState()` (direct read of the live mutable state, for
imperative code like chart draw loops that don't subscribe) vs `getSnapshot()`
(the stable snapshot for React).

## api.ts — the car client

`api.ts` talks to Sunbeam (see [sunbeam_api.md](sunbeam_api.md)):

- **`fetchEvents()`** → `GET /events` — list of recording events.
- **`fetchSignals(event)`** → `GET /events/{event}/signals` — the signal
  manifest for that event. The app *adopts* these dynamically via
  `replaceSignals`, which swaps out the baseline static manifest.
- **`onEventSelected(event)`** — fetches the manifest, builds `SignalDef`s,
  assigns colors by source (`assignColors`), then opens the live stream.
- **`connectStream()`** — opens an SSE `EventSource` on
  `/events/{event}/data/stream?signals=…`. Handles three event types: `meta`
  (logged as a sanity check), `data` (signal batches), and `gps` (GPS batches).
  Both `data` and `gps` batches feed the same `push` / `pushGPS` pipeline.
- **`disconnectStream()`** — closes the `EventSource`. Reconnect logic is left
  to the browser: `EventSource` auto-reconnects and sends `Last-Event-ID` so the
  server can resume without gaps.

## signalMapping.ts — concepts, not names

Tabs shouldn't hard-code `'VehicleSpeed'` everywhere, because a car event's
manifest may rename fields. `signalMapping.ts` fixes that with a concept table:

```ts
const OVERVIEW_MAPPING = ['vehicleSpeed', 'packVoltage', 'packCurrent', …] as const
```

A tab says "I want the `vehicleSpeed` value", and `resolveFields()` finds which
field in the *current* manifest provides it (via the `FIELD_KEY` field→key
bridge in constants.ts). Missing concepts resolve to `null` and render as `—`,
with a one-time console warning. `useConceptValues()` / `useOverviewMapping()`
wrap this in a hook so tabs get `{ vehicleSpeed: number | null, … }`
directly.

## index.ts — the public API

`index.ts` is the single import point for everything outside `telemetry/`. It
re-exports:

- **Hooks** (start with `use`): `useTelemetry`, `useSignals`, `useStages`,
  `useLatest`, `useGpsHistory`, `useActiveFields`, `useEvents`,
  `useSourceStatus`.
- **Actions** (imperative calls): `boot`, `shutdown`, `setActiveFields`,
  `onEventSelected`, `loadEvents`, `connectStream`, `disconnectStream`,
  `getState`, etc.
- **Boot helpers:** `boot()` connects to the Sunbeam pipeline; `shutdown()`
  closes the stream (`src/telemetry/index.ts:60`).

`boot()`/`shutdown()` are called from `App.tsx:26` in a `useEffect` — start
telemetry when the app mounts, tear it down when it unmounts.

## How it all fits together

```
api.ts ──pushes──▶ store.ts (push / pushGPS)
                         │ scheduleEmit() → snapshot + notify
                         ▼
                  index.ts hooks (useTelemetry, useLatest, …)
                         ▼
                  tabs & components re-render
```

The beauty of this design: **`store.ts` is the only file that knows about data
arrival, and the UI is the only thing that knows about rendering.** Everything
funnels through the one pipeline, so the UI never cares about how the data got
there.
