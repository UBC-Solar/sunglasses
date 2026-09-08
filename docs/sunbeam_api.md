# Sunbeam API Contract

The endpoints the app uses in Car mode (from `src/telemetry/api.ts`). This is
the contract the app *expects*; Sunbeam's full API may have more.

## Base URL

- Dev: Vite proxies `/events` → `http://localhost:8000` (`vite.config.ts`);
  the app uses same-origin `API_BASE_URL = ''`.
- Packaged Electron: set `VITE_API_BASE` at build time.
- Sunbeam sends no CORS headers, hence the dev proxy.

## Endpoints

### `GET /events`

List of recording events:

```json
[{ "name": "2026-06-01 Test", "status": "recording" }]
```

Used by `loadEvents()`; populates the header's `EventPicker`. Non-OK → `[]`.

### `GET /events/{event}/signals`

Signal manifest:

```json
[
  { "name": "VehicleVelocity", "source": "ingress", "unit": "m/s" }
]
```

Used by `onEventSelected()`; each entry → a `SignalDef` (`field` ← name,
`stage` ← lowercased source, `unit` ← unit, `color` ← assigned per source from
`PALETTE`, `decimals`/`yMin`/`yMax` ← defaults the plot widens at runtime). The
manifest is **adopted** via `replaceSignals`, which swaps it in and wipes old
history.

### `GET /events/{event}/data/stream?signals=a,b,c`

SSE stream. `signals=` is required (422 if empty); the app subscribes to every
manifest field. Three event types:

- **`meta`** — sent once; logged as a sanity check, otherwise ignored.
- **`data`** — signal batches: every subscribed signal present as
  `{ timestamps, values }` (empty arrays if nothing new). GPS may ride along as
  `lat`/`lon` keys or as `LatitudeFiltered`/`LongitudeFiltered` fields.
- **`gps`** — a dedicated GPS event `{ timestamps, lat, lon }`.

All GPS forms feed `pushGPS` (the trace), not the signal pipeline.

## Reconnect

The app does **not** reconcile manually. `EventSource` reconnects automatically
and sends the last received event `id` as `Last-Event-ID`; the server is
expected to resume from there without gaps or duplicates. Revisit only if
real-car testing shows missed data.