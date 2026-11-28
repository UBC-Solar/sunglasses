// Default '' routes same-origin (dev: Vite proxies /events to Sunbeam via
// vite.config.ts server.proxy). Set VITE_API_BASE at build time for a packaged
// Electron app that must hit Sunbeam directly. TODO: settings panel later.
export const API_BASE_URL =
  typeof import.meta.env !== 'undefined' && import.meta.env.VITE_API_BASE
    ? import.meta.env.VITE_API_BASE
    : ''

// Signal names. Every signal has one local name used everywhere in the app
// (store, tabs, plots, CSV). By default the local name is the Sunbeam name
// unchanged (PascalCase, acronyms kept: PackVoltage, MPPTInputCurrentA).
//
// SIGNAL_ALIASES handles Sunbeam renames: local name → other Sunbeam names
// that mean the same measurement. A Sunbeam signal with any of those names is
// given the local name instead. Names can't reveal that two signals are the
// same measurement, so entries are added by hand when a rename is spotted.
// Use the name current Sunbeam pipelines report as the local name.
export const SIGNAL_ALIASES: Record<string, string[]> = {
  VehicleSpeed: ['VehicleVelocity'], // VehicleVelocity: older pipelines
}

// SIGNAL_ALIASES flipped once at load: Sunbeam alias → local name. This is
// what api.ts checks each Sunbeam signal against (one lookup per signal).
export const ALIAS_TO_LOCAL: Record<string, string> = Object.fromEntries(
  Object.entries(SIGNAL_ALIASES).flatMap(([local, aliases]) => aliases.map(a => [a, local])),
)

export const MAX_MS = 3600 * 1000

// How often GET /events is re-polled: retries while Sunbeam is unreachable,
// and picks up events created after launch.
export const EVENTS_POLL_MS = 5000

// Delay before reopening a data stream the server refused (see api.ts).
export const STREAM_RETRY_MS = 5000

export const GPS_TELEPORT_THRESHOLD_M = 1000

export const PALETTE = ['#60a5fa', '#c94f3e', '#3d9e6b', '#a78bfa', '#f472b6', '#38bdf8', '#c9a84c']
