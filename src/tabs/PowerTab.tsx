// Live view of array power and pack voltage: last-minute graphs plus the
// current value. Clicking a chart opens that signal in the Data tab.

import { useMemo } from 'react'
import { useTelemetry } from '../telemetry'
import { POWER_MAPPING, resolveFields, usePowerMapping } from '../telemetry/signalMapping'
import type { Point, SignalDef } from '../telemetry/types'
import type { OpenInData } from './index'
import { EChart } from '../components/EChart'
import { miniLineOption } from '../components/charts/miniLine'
import { fmt } from '../components/charts/theme'

// Window shown on both power graphs and sent along on a data-tab jump
const WINDOW_MS = 60_000

function PowerRow({ m, hist, value, nowMs, onOpen }: {
  m?: SignalDef
  hist?: Point[]
  value: number | null
  nowMs: number
  onOpen?: () => void
}) {
  const { option, showEmpty } = useMemo(() => {
    if (!m) return { option: null, showEmpty: true }
    const pts = hist ? hist.filter(p => p.t >= nowMs - WINDOW_MS && p.t <= nowMs) : []
    return {
      option: miniLineOption(pts, m.color, m.decimals, nowMs - WINDOW_MS, nowMs),
      showEmpty: pts.length < 2,
    }
  }, [m, hist, nowMs])

  return (
    <div className="power-row">
      <div
        className="power-chart"
        title={m ? `Open ${m.label} in Data tab` : undefined}
        onClick={m ? onOpen : undefined}
      >
        {option && <EChart className="power-chart-fill" option={option} />}
        {showEmpty && <div className="power-chart-empty">{m ? 'No data yet' : 'No signal'}</div>}
      </div>
      <div className="power-num">
        <div className="power-num-label">{m?.label ?? '—'}</div>
        <div className="power-num-val" style={{ color: m?.color ?? 'var(--text)' }}>
          {fmt(value, m?.decimals ?? 1)}
        </div>
        <div className="power-num-unit">{m?.unit ?? ''}</div>
      </div>
    </div>
  )
}

function PowerTab({ onOpenInData }: {
  onOpenInData?: OpenInData
}) {
  const { signals, history, nowMs } = useTelemetry()
  const values = usePowerMapping()
  const resolved = useMemo(() => resolveFields(signals, POWER_MAPPING), [signals])

  return (
    <div id="powerTab">
      <div className="power-grid">
        {POWER_MAPPING.map(key => {
          const field = resolved[key]
          const m = field ? signals.find(s => s.field === field) : undefined
          return (
            <PowerRow
              key={key}
              m={m}
              hist={m ? history[m.field] : undefined}
              value={values[key]}
              nowMs={nowMs}
              onOpen={m && onOpenInData
                ? () => onOpenInData(m.field, nowMs - WINDOW_MS, nowMs)
                : undefined}
            />
          )
        })}
      </div>
    </div>
  )
}

export default PowerTab