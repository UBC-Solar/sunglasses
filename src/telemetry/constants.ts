// Default '' routes same-origin (dev: Vite proxies /events to Sunbeam via
// vite.config.ts server.proxy). Set VITE_API_BASE at build time for a packaged
// Electron app that must hit Sunbeam directly. TODO: settings panel later.
export const API_BASE_URL =
  typeof import.meta.env !== 'undefined' && import.meta.env.VITE_API_BASE
    ? import.meta.env.VITE_API_BASE
    : ''

// Field → concept-key bridge. The dashboard resolves signals by their stable
// concept key (what the mapping tables reference), then looks up the live
// Sunbeam field name at runtime. This table mirrors the car's actual signal
// manifest (one entry per reported field). Labels, units, colors, and ranges
// are intentionally *not* hardcoded — the UI shows the dynamic names/units the
// car reports. Regenerate with `npm run fetch-signals` if the manifest drifts.
export const FIELD_KEY: Record<string, string> = {
  AcceleratorPosition: 'throttle',
  ArrayPower: 'arrayPower',
  BrakePressed: 'brake',
  EnergyFromIntegratedPower: 'energyCoulomb',
  EnergyVOLExtrapolated: 'energyVoltEst',
  IntegratedPackPower: 'energyIntegrated',
  LatitudeFiltered: 'latFiltered',
  LatitudeRaw: 'latRaw',
  LongitudeFiltered: 'lonFiltered',
  LongitudeRaw: 'lonRaw',
  MPPTInputCurrentA: 'arrayCurrentA',
  MPPTInputCurrentB: 'arrayCurrentB',
  MPPTInputVoltageA: 'arrayVoltageA',
  MPPTInputVoltageB: 'arrayVoltageB',
  MaximumModuleVoltage: 'maxCellVoltage',
  MinimumModuleVoltage: 'minCellVoltage',
  MotorCurrent: 'motorCurrent',
  MotorCurrentDirection: 'motorCurrentDirection',
  MotorEfficiency: 'motorEfficiency',
  MotorPower: 'motorPower',
  PackCurrent: 'packCurrent',
  PackPower: 'packPower',
  PackVoltage: 'packVoltage',
  VehicleSpeed: 'speed',
}

export const MAX_MS = 3600 * 1000

export const GPS_TELEPORT_THRESHOLD_M = 1000

export const PALETTE = ['#60a5fa', '#c94f3e', '#3d9e6b', '#a78bfa', '#f472b6', '#38bdf8', '#c9a84c']
