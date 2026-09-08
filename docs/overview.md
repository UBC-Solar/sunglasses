# Overview: React + Electron + TypeScript

Big-picture description of the app and how the technologies fit together.

## What the app is

A telemetry dashboard for the UBC Solar car. The car streams sensor data (pack
voltage, motor power, speed, GPS, …) over the Sunbeam HTTP/SSE API; the app
renders it as live readings, time-series plots, a color-coded GPS map with
replay, lap analysis, and calculations. There is no bundled simulator — every
number on screen comes from a live Sunbeam event you pick in the header.

## The stack

| Tech | Role |
| --- | --- |
| **React** | Renders the UI as components that re-render when state changes. |
| **TypeScript** | Typed superset of JS; `.ts` (no JSX) / `.tsx` (JSX). `tsc -b` type-checks only; Vite compiles. |
| **Vite** | Dev server + bundler; hot-reload; prod build into `dist/`. |
| **Electron** | Desktop shell loading `dist/index.html` (dev loads the Vite server). |

Electron is just a window — 95% of development happens in the browser with
`npm run dev`.

## Structure

```
src/
├── main.tsx           # React entry point
├── App.tsx            # layout + tab switching (owns `tab`, `search`, `jump`)
├── components/        # Header, Sidebar, EChart, PlotCanvas, pickers, charts/
├── tabs/              # Overview, Data, Map, Calc, LapAnalysis, Power
├── telemetry/         # the data layer (see below)
└── css/dashboard.css
```

## The two worlds

- **Telemetry layer (`src/telemetry/`)** — no React, no DOM. Owns the signal
  manifest, in-memory store, and Sunbeam API client.
- **UI layer (`src/components/`, `src/tabs/`)** — no data fetching. Renders
  whatever the hooks hand them.

Public surface of the telemetry layer (`src/telemetry/index.ts`):
`useTelemetry()`, `useEvents()`, `useSourceStatus()`, `getState()`,
`setActiveFields()`, `onEventSelected()`, `boot()`, `shutdown()`.

## App layout

```
<App>
├── <Header>            logo, tab nav, connection status, event picker, search
├── <Sidebar>           signal list grouped by stage (Data tab only)
└── <div id="mainContent">
    ├── <OverviewTab>     tab === 'overview'
    ├── <DataTab>         tab === 'data'      (consumes `jump`)
    ├── <MapTab>          tab === 'map'
    ├── <CalcTab>         always mounted; `active` toggles its CSS class
    ├── <LapAnalysisTab>  tab === 'lapanalysis'
    └── <PowerTab>        tab === 'power'
```

Mental model: **state → render**. `App` keeps `tab` in state; the matching
component renders. See [data_flow.md](data_flow.md) and
[react_patterns.md](react_patterns.md).