# The Telemetry System

`src/telemetry/` owns all data. It deliberately contains **no React** —
components subscribe to it through hooks.

## File map

```
src/telemetry/
├── types.ts          # shared shapes: SignalDef, Point, TelemetryState, ApiEvent…
├── constants.ts      # API base URL, FIELD_KEY, MAX_MS, GPS threshold, PALETTE
├── store.ts          # in-memory store + subscription engine
├── api.ts            # Sunbeam client (HTTP + live SSE stream)
├── signalMapping.ts  # concept keys → live field names, plus value hooks
└── index.ts          # the public API for the rest of the app
```

## Types (`types.ts`)

Core shape — one signal:

```ts
interface SignalDef {
  field: string      // machine name, e.g. 'VehicleVelocity'
  key: string        // stable concept key, e.g. 'vehicleSpeed'
  stage: string      // group id
  label: string      // display name
  unit: string
  color: string      // hex, used everywhere it's drawn
  decimals: number
  yMin: number; yMax: number   // nominal plot range
  help: string       // tooltip text
  transform?(raw: number): number
}
```

`Point { t, v }` is a sample; `TelemetryState` is the entire app state held in
the store.

## Store (`store.ts`)

A module-level singleton:

- **Mutations** (`push`, `pushGPS`, `replaceSignals`, `setActiveFields`, …)
  write into `state`, then schedule a notification.
- **Coalescing** — the first mutation schedules a microtask; all mutations of a
  batch land before it runs, so React re-renders once per emit.
- **Snapshot** — `snapshot = { ...state }` is replaced on each emit and stays
  reference-stable between emits (required by `useSyncExternalStore`).
- **`push(field, t, raw)`** — appends `{ t, v }` (applying `transform`), trims
  history older than `MAX_MS` (1 h), updates `latest`, emits.
- **`pushGPS`** — same for GPS; wipes the trace if a jump exceeds
  `GPS_TELEPORT_THRESHOLD_M` (1 km).
- **`getState()`** — live state, for imperative renderers that don't subscribe.
- **`subscribe` / `getSnapshot`** — for React.

## API client (`api.ts`)

- `fetchEvents()` → `GET /events`
- `fetchSignals(event)` → `GET /events/{event}/signals` — the manifest the app
  adopts via `replaceSignals` (wipes old history, builds `SignalDef`s, colors by
  source).
- `onEventSelected(event)` — fetch manifest → adopt → `connectStream()`.
- `connectStream()` — SSE `EventSource` on `…/data/stream?signals=…`; handles
  `meta`, `data`, and `gps` events, routing everything into `push`/`pushGPS`.
- `disconnectStream()` — closes the source. **No manual reconnect**: the browser
  auto-reconnects and the server resumes via `Last-Event-ID`.

## Signal mapping (`signalMapping.ts`)

Tabs ask for **concept keys** (`vehicleSpeed`) instead of hardcoded field names,
because car events may rename fields.

- `OVERVIEW_MAPPING` / `CALC_MAPPING` — separate ~18-key lists for the Overview
  and Calc tabs (kept independent so each can diverge).
- `POWER_MAPPING` — `arrayPower`, `packVoltage` (Power tab).
- `resolveFields(signals, keys)` — key → field name, warning once per missing
  key (renders as `—`).
- `useConceptValues(keys)` — hook returning `{ [key]: number | null }`.
- `useOverviewMapping()` / `usePowerMapping()` — ready-made per-tab hooks.

## Public API (`index.ts`)

Everything outside `telemetry/` imports from here only:

- Hooks: `useTelemetry`, `useEvents`, `useSourceStatus`.
- Actions: `boot`, `shutdown`, `getState`, `setActiveFields`, `onEventSelected`.

`boot()`/`shutdown()` run from `App.tsx` on mount/unmount.

## Flow

```
api.ts ──push/pushGPS──▶ store.ts ──scheduleEmit()──▶ snapshot + listeners
                                                     └──▶ index.ts hooks
                                                          └──▶ components re-render
```

All data funnels through the one pipeline, so the UI never cares how it arrived.