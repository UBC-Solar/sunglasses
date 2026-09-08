# The Tabs

Six screens switched from the header nav (`src/tabs/index.ts`):
Overview, Data, Map, Calculations, Lap Analysis, Power.

## Overview — `OverviewTab.tsx`

Live dashboard of the core signals (speed, battery, power, solar, cells, drive,
energy, lap). Values come from `useOverviewMapping()` (OVERVIEW_MAPPING
concept keys → values), so an event whose manifest lacks a signal just shows
`—`.
Rendering is math on those values: km/h conversion, `k` power formatting,
brake/regen pills, cell-balance color.

## Data — `DataTab.tsx`

Time-series plots. Up to 3 signals selected via the sidebar (`activeFields` in
the store).

- **Live / Static modes** — `staticMode` local state. Live rides the store's
  `nowMs`; static freezes a `from`/`to` range (typed or panned/zoomed). The
  range is passed to PlotCanvas as a memoized `view`.
- **Pan/zoom** — handled imperatively in PlotCanvas (wheel, drag, pinch,
  dbl-click); every interaction calls `onWindow(from, to)` → static mode.
- **Export CSV** — static mode only; `exportCsv.ts` builds
  `timestamp_utc, elapsed_s, <fields…>` rows.
- **Jump requests** — accepts a `jump` prop (from Calc/Power) that freezes the
  range.

### PlotCanvas

Builds the ECharts option in a `useMemo` — one yAxis + line series per signal,
windowed via binary search (`sliceWindow`). Y-domain zooms into visible data
when inside the manifest range, else widens so traces never clip. Live mode
adds a last-sample endpoint dot; live axis labels show relative `-Ns`.

## Map — `MapTab.tsx`

Leaflet GPS trace, colored by a selected signal.

- Leaflet is **dynamically imported** in a mount effect (it touches
  `window`/`document` at import; dynamic import keeps it SSR-safe).
- `drawTrace()` colors each GPS point by the nearest sample of the chosen
  signal (`nearestMetric` + `metricToColor` gradient). It re-runs on each emit.
- **Range controls** are lap-based: a lap range (or "Single lap") resolved to a
  `[start, end]` fraction of the trace via the `LapIndex` history.
- **Replay** animates a car marker along the trace at 1×/5×/10×/30× via
  `setTimeout` scaled by real inter-sample gaps.
- Teleport: the store wipes `gpsHistory` on a >1 km jump; the map refits.

## Calculations — `CalcTab.tsx`

Raw per-signal stats (`start`, `end`, `min`, `max`, `mean`) over a chosen time
range or lap range. No cross-signal math.

1. Pick Time (two DateTimePickers) or Laps, click **Analyse**.
2. `runCalculations()` resolves CALC_MAPPING keys, slices each signal's
   history to the range, and summarizes it.
3. Results render in collapsible sections with one **mini-chart** per signal;
   clicking a mini-chart jumps to the Data tab frozen to that range
   (`onOpenInData`). Mini-charts are built with the shared
   `components/charts/miniLine.ts` option.

CalcTab stays **mounted even when inactive** so results/expansion survive tab
switches; the `active` prop only toggles the CSS class.

## Lap Analysis — `LapAnalysisTab.tsx`

Compares one metric across laps: one dot per lap, trend line, stats row
(shown/total, mean, best, worst, trend).

`getLapData()` groups every sample into laps **by timestamp** (which lap was in
effect at sample time), not by array index — correct when signals stream at
different rates. Controls: metric dropdown (grouped by stage), aggregation
(mean/median/max/min; min/max tooltips show when the extreme happened), lap
range. Recomputes live via the `dataVersion` store bump. Explicit empty states
(no metric, no lap data, no laps yet, out of range).

## Power — `PowerTab.tsx`

Live last-minute graphs + current values for `arrayPower` and `packVoltage`
(the POWER_MAPPING). Clicking a chart opens that signal in the Data tab. Built
on the same `miniLine` option as Calc's mini-charts; mounted only when active.