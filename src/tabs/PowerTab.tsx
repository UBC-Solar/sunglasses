// Live view of array power and pack voltage: last-minute graphs plus the
// current value. Clicking a chart opens that signal in the Data tab.

import { useMemo } from 'react'
import { useTelemetry } from '../telemetry'
import { POWER_SIGNALS, findSignals, useSignalValues } from '../telemetry/signalMapping'
import type { Point, SignalDef } from '../telemetry/types'
import type { OpenInData } from './index'
import { EChart } from '../components/EChart'
import { miniLineOption } from '../components/charts/miniLine'
import { fmt } from '../components/charts/theme'

// Window shown on both power graphs and sent along on a data-tab jump
const WINDOW_MS = 60_000

function PowerRow({ m, hist, value, latestMs, onOpen }: {
  m?: SignalDef
  hist?: Point[]
  value: number | null
  latestMs: number | null
  onOpen?: () => void
}) {
  const { option, showEmpty } = useMemo(() => {
    // The last minute of data, ending at the newest sample; nothing until one arrives.
    if (!m || latestMs === null) return { option: null, showEmpty: true }
    const pts = hist ? hist.filter(p => p.t >= latestMs - WINDOW_MS && p.t <= latestMs) : []
    return {
      option: miniLineOption(pts, m.color, m.decimals, latestMs - WINDOW_MS, latestMs),
      showEmpty: pts.length < 2,
    }
  }, [m, hist, latestMs])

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
  const { signals, history, latestMs } = useTelemetry()
  const values = useSignalValues(POWER_SIGNALS)
  const found = useMemo(() => findSignals(signals, POWER_SIGNALS), [signals])

  return (
    <div id="powerTab">
      <div className="power-grid">
        {POWER_SIGNALS.map(name => {
          const m = found[name] ?? undefined
          return (
            <PowerRow
              key={name}
              m={m}
              hist={m ? history[m.localName] : undefined}
              value={values[name]}
              latestMs={latestMs}
              onOpen={m && onOpenInData && latestMs !== null
                ? () => onOpenInData(m.localName, latestMs - WINDOW_MS, latestMs)
                : undefined}
            />
          )
        })}
      </div>
    </div>
  )
}

export default PowerTab