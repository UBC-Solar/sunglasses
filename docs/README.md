# Documentation

Short guides for the `sunglasses` telemetry dashboard. Start here if you're new.

## Reading order

overview → data_flow → telemetry → tabs → components → react_patterns →
sunbeam_api → development (start with overview).

## Repo map

```
src/
├── main.tsx           # React entry point
├── App.tsx            # layout + tab switching
├── components/        # reusable UI (Header, Sidebar, charts, pickers)
├── tabs/              # the 6 tab screens
├── telemetry/         # the data layer (no React)
└── css/dashboard.css  # all styling
electron/main.cjs      # Electron shell (window + load)
vite.config.ts         # dev server + /events proxy to Sunbeam
```

## The big split

- **`src/telemetry/`** knows nothing about React — it owns the data.
- **`src/components/` + `src/tabs/`** never fetch data — they render what the
  telemetry layer hands them.
- The bridge is the hooks in `src/telemetry/index.ts` (`useTelemetry`,
  `useEvents`, `useSourceStatus`).

## Terms

- "Signal" = a named telemetry channel (e.g. `VehicleVelocity`).
- "Stage" = a signal group (the manifest's `source`).
- Line references in docs are approximate and can drift — the source is the
  source of truth.