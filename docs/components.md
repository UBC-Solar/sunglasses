# Shared Components

`src/components/` holds reusable UI pieces.

```
components/
├── Header.tsx           top bar: logo, tab nav, status, event picker, search
├── Sidebar.tsx          signal list grouped by stage (Data tab)
├── EChart.tsx           thin React wrapper around ECharts
├── PlotCanvas.tsx       the interactive time-series chart (Data tab)
├── DateTimePicker.tsx   six-segment date/time input
├── EventPicker.tsx      car event dropdown
├── SearchBox.tsx        signal search input
├── ConnectionStatus.tsx Sunbeam status badge
└── charts/
    ├── theme.ts         chart constants + formatting helpers (fmt, fmtVal, fmtClock)
    └── miniLine.ts      shared compact line-chart option builder
```

## EChart

The wrapper every chart uses. Pass an `option`:

```tsx
<EChart option={option} />
```

It inits/charts on mount, resizes via `ResizeObserver`, and applies every new
option with `setOption(option, { notMerge: true })`. **`notMerge` is deliberate
** — ECharts' default by-id merge corrupts the multi-`yAxis`→series layout when
the signal count changes (1→2→3). Optional `chartRef`/`divRef` expose the
instance/DOM for imperative work. ECharts is tree-shaken: only the modules the
app uses are registered (`echarts.use([...])`).

## PlotCanvas

The Data tab's chart. The `option` is built in a `useMemo` from store data;
wheel/drag/touch pan-zoom is attached as raw DOM listeners in an effect (to
match the legacy canvas widget's behavior). A `view` prop
(`{ staticMode, staticFrom, staticTo, windowSec, activeFields }`) drives
everything; refs (`viewRef`, `onWindowRef`, `onResetRef`) bridge effects and
render.

## Header, Sidebar, SearchBox, ConnectionStatus, EventPicker

- **Header** — controlled by `App` (`activeTab`, `onTab`, `search`, `onSearch`).
- **Sidebar** — reads the store via `useTelemetry`; stage collapsible groups;
  click to plot, Ctrl/⌘-click to toggle (max 3); search filters rows.
- **SearchBox** — tiny controlled input.
- **ConnectionStatus** — badge from `useSourceStatus` (STANDBY/CONNECTING/LIVE).
- **EventPicker** — dropdown of `GET /events`; calls `onEventSelected(name)`.

## DateTimePicker

Controlled six-segment picker (y-mo-d h:mi:s) with wheel / drag / arrow-key
stepping and typed input. Parent owns the committed ms value; external `value`
changes resync the segments (private `lastCommitted` ref avoids stomping
in-progress edits). A `flash` prop draws a red border for invalid ranges.

## Patterns worth copying

1. **Controlled components everywhere** — `value` + `onChange` props, never
   internal state where ownership must live higher.
2. **Store access via hooks** (`useTelemetry`, `useSourceStatus`, `useEvents`);
   direct `getState()` only in imperative renderers (PlotCanvas, MapTab).
3. **Every effect returns a cleanup** — EChart disposes the chart, PlotCanvas
   removes DOM listeners, DateTimePicker removes window listeners. This is what
   makes the app safe under StrictMode double-mounting.