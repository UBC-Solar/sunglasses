import { useSyncExternalStore } from 'react'
import { getSnapshot, subscribe } from './store'
import type { SignalDef } from './types'

// Which signals each tab shows, by local name (the Sunbeam name, or the local
// name SIGNAL_ALIASES gives it — see constants.ts). A name the current event doesn't
// report renders '—' and warns once.

// To show a signal on the Overview tab: add its name here, then add the card
// markup in OverviewTab.tsx.
export const OVERVIEW_SIGNALS = [
  'VehicleSpeed', 'PackVoltage', 'PackCurrent', 'PackPower', 'MotorPower', 'BrakePressed',
  'ArrayPower', 'MPPTInputCurrentA', 'MPPTInputCurrentB', 'MPPTInputVoltageA', 'MPPTInputVoltageB',
  'MaximumModuleVoltage', 'MinimumModuleVoltage',
  'MotorCurrent', 'MotorEfficiency', 'AcceleratorPosition',
  'IntegratedPackPower',
  'LapIndex',
] as const

// Signals the Calc tab reports stats for. Adding a name here is enough — the
// tab renders every listed signal the event reports.
export const CALC_SIGNALS = [
  'VehicleSpeed', 'PackVoltage', 'PackCurrent', 'PackPower', 'MotorPower', 'BrakePressed',
  'ArrayPower', 'MPPTInputCurrentA', 'MPPTInputCurrentB', 'MPPTInputVoltageA', 'MPPTInputVoltageB',
  'MaximumModuleVoltage', 'MinimumModuleVoltage',
  'MotorCurrent', 'MotorEfficiency', 'AcceleratorPosition',
  'IntegratedPackPower',
  'LapIndex',
] as const

export const POWER_SIGNALS = [
  'ArrayPower', 'PackVoltage',
] as const

// Lap number signal used by Calc, Lap Analysis, and Map lap ranges.
export const LAP_SIGNAL = 'LapIndex'

export type OverviewSignal = (typeof OVERVIEW_SIGNALS)[number]

// Warn once per name while it stays missing; if it later appears and then
// disappears again, warn once more. Prevents console spam during live ticks.
const warned = new Set<string>()

// Look up each listed name in the current manifest: its SignalDef, or null
// (with a one-time warning) when the event doesn't report it.
export function findSignals<T extends readonly string[]>(
  signals: SignalDef[],
  names: T,
): Record<T[number], SignalDef | null> {
  const out = {} as Record<string, SignalDef | null>
  for (const name of names) {
    const signal = signals.find(s => s.localName === name) ?? null
    out[name] = signal
    if (signal) {
      warned.delete(name)
    } else if (!warned.has(name)) {
      warned.add(name)
      console.warn(`[signalMapping] "${name}" is not in this event's manifest.`)
    }
  }
  return out
}

// Latest value of each listed signal (null until data arrives or if missing).
export function useSignalValues<T extends readonly string[]>(
  names: T,
): Record<T[number], number | null> {
  const { latest } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const out = {} as Record<string, number | null>
  for (const name of names) out[name] = latest[name]?.value ?? null
  return out
}
