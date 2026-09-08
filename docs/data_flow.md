# Data Flow

Two directions: **telemetry in** (source → screen) and **user input out**
(click → state → render).

## Direction 1: Telemetry → screen

```
SSE 'data'/'gps' event (api.ts:connectStream)
   └─ pushStreamBatch → push(field,t,raw) / pushGPS(t,lat,lon)
      └─ store.ts: append to history/latest/gpsHistory, trim >MAX_MS, scheduleEmit()
         └─ scheduleEmit: snapshot = {...state}, bump dataVersion/nowMs, notify
            └─ index.ts hooks (useTelemetry) → subscribed components re-render
```

Walk-through for one speed sample: `api.ts` calls `push('VehicleVelocity', t,
15.2)` → the store appends `{ t, v }` to `history['VehicleVelocity']`, sets
`latest` to `{ prev: 15.0, value: 15.2 }`, trims, and schedules one emit. All
pushes in a batch share one emit, so React re-renders once per batch. The
Sidebar row shows `15.2`; if the field is plotted, PlotCanvas rebuilds its
option.

Notes:

- Mutations touch `state` in place; React reads the copied `snapshot`, which is
  reference-stable between emits — that's what makes `useSyncExternalStore` safe.
- Picking an event calls `replaceSignals`, which swaps the manifest and wipes
  `history`/`latest` so no stale data leaks into the new event.

## Direction 2: User input → state → render

React's rule: the UI is a derived view of state; the only way to change the UI
is to change state. Example — clicking a signal in the sidebar:

```
click → Sidebar.onSignalClick(field, multi) → setActiveFields([...])
     → store activeFields change → emit → DataTab re-renders with the new field
```

Where state lives:

| State | Lives in | Changed by |
| --- | --- | --- |
| Telemetry (history, latest, GPS) | `store.ts` | `push`, `pushGPS` |
| Connection status, events, selected event | `store.ts` | `setSourceStatus` / `setEvents` / `onEventSelected` |
| Active plot fields | `store.ts` | `setActiveFields` |
| Active tab / search / jump | `App.tsx` | `setTab`, `setSearch`, `setJump` |
| Each tab's local UI (mode, ranges, drafts) | the tab component | local setters |

Rule of thumb: telemetry goes in `store.ts`; UI preferences go in the nearest
component. If two unrelated components need the same value, hoist it.

## Jump flow (Calc/Power → Data)

Clicking a mini-chart in Calc (or a Power chart) opens that signal in the Data
tab frozen to the same range:

```
onOpenInData(field, from, to)   (CalcTab / PowerTab)
   └─ App.openInDataTab: setActiveFields([field]); setJump({field,from,to}); setTab('data')
      └─ <DataTab jump={jump}> adjusts its state during render: static mode + range
         └─ PlotCanvas renders the frozen view
```

Manual tab switches clear `jump` so a stale request never re-applies.