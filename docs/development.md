# Development Guide

Commands, config, and gotchas.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (browser only), port 5183 |
| `npm run electron:dev` | Vite + Electron window pointed at it |
| `npm run build` | `tsc -b` (type-check) + `vite build` → `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run lint` | ESLint over the project |
| `npm run fetch-signals` | Regenerate `FIELD_KEY` from a live Sunbeam manifest |
| `npm run electron:build` | Build for a local Sunbeam, then open Electron |

There is **no test suite**. The "tests" are `npm run build` (type-check) and
`npm run lint`.

## Config

- **`vite.config.ts`** — `base: './'` (relative assets, needed for Electron's
  `file://` loading); dev proxy `/events` → `http://localhost:8000` (Sunbeam
  sends no CORS headers).
- **`tsconfig*.json`** — solution file referencing `app` (checks `src/`) and
  `node` (checks `vite.config.ts`). Both `noEmit` and strict-ish:
  `erasableSyntaxOnly` (no enums / parameter properties — use plain types and
  `as const`).
- **`eslint.config.js`** — flat config: recommended JS/TS, react-hooks (rules
  of hooks + cleanup), react-refresh.
- **`electron/main.cjs`** — ~20-line shell; loads the Vite URL in dev, else
  `dist/index.html`.

## Known gotchas

1. **Leaflet dynamic import + `default` quirk** — `MapTab` imports Leaflet in a
   mount effect (SSR-safety); Vite's prod build emits it as a default-only
   export, so code does `ns.default ?? mod`.
2. **ECharts `notMerge: true`** — the app passes a complete option each rebuild;
   ECharts' default by-id merge corrupts the multi-axis layout when the signal
   count changes. Do not switch to plain `setOption(option)`.
3. **History trims to 1 hour** — `MAX_MS` in `constants.ts`. Bump it (and watch
   memory) if longer analysis windows are needed.
4. **GPS teleport resets the trace** — a >1 km jump wipes `gpsHistory`; the map
   detects the shrink and refits.
5. **StrictMode double-invocation** — every effect must return a cleanup
   (EChart disposes the chart, listeners are removed, etc.), else dev shows
   duplicate behavior.
6. **Signals start with default 0..1 plot ranges** — the manifest only carries
   name/source/unit, so `yMin/yMax` begin at 0..1; `PlotCanvas` zooms into the
   visible data and widens the domain when live values exceed the defaults.
7. **No manual SSE reconnect** — `EventSource` auto-reconnects and the server
   resumes via `Last-Event-ID`. Don't add reconnect logic.

## Typical dev loop

1. `npm run dev` — browser first; it's faster than Electron.
2. Edit — Vite hot-reloads (Fast Refresh).
3. `npm run lint` — keep the Rules of Hooks happy.
4. `npm run build` — type-check before finishing.
5. `npm run electron:dev` — check the desktop shell occasionally.
6. Test against a local Sunbeam on `localhost:8000`.