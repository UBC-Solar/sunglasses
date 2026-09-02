// array power and pack voltage, last min graphs and curr value
// and changes i want to do.

import { useMemo } from 'react'
import { useTelemetry } from  '../telemetry'
import { POWER_MAPPING, resolveFields, usePowerMapping } from '../telemetry/signalMapping'
import type { Point, SignalDef } from '../telemetry/types'
import { EChart } from '../components/EChart'
import type { EChartsCoreOption } from '../components/EChart'
import { CHART, fmtVal, hexToRgba } from '../components/charts/theme'

// Window shown on both power graphs and sent along on a data-tab jump
const WINDOW_MS = 60_000

function fmt(v: number | null, dec: number): string {
    return v !== null && !isNaN(v) ? v.toFixed(dec) : '-'
}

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
    let yMin = 0, yMax = 1
    if (pts.length) {
      let lo = Infinity, hi = -Infinity
      for (const p of pts) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v }
      yMin = lo; yMax = hi
      if (yMax - yMin < 1e-9) { yMin -= 1; yMax += 1 }
    }
    const pad = (n: number) => String(n).padStart(2, '0')
    const option = {
      animation: false,
      grid: { left: 46, right: 12, top: 10, bottom: 22 },
      xAxis: {
        type: 'time',
        min: nowMs - WINDOW_MS,
        max: nowMs,
        axisLine: { lineStyle: { color: CHART.axis, width: 1 } },
        axisTick: { show: false },
        axisLabel: {
          color: CHART.label,
          fontFamily: CHART.font,
          fontSize: CHART.fontSmall,
          formatter: (val: number) => {
            const d = new Date(val)
            return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
          },
        },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        min: yMin,
        max: yMax,
        splitNumber: 4,
        axisLine: { lineStyle: { color: CHART.axis, width: 1 } },
        axisTick: { show: false },
        axisLabel: {
          color: CHART.label,
          fontFamily: CHART.font,
          fontSize: CHART.fontSmall,
          formatter: (val: number) => fmtVal(val, m.decimals),
        },
        splitLine: { show: true, lineStyle: { color: CHART.grid, width: 0.5 } },
      },
      series: [{
        type: 'line',
        data: pts.map(p => [p.t, p.v]),
        showSymbol: false,
        animation: false,
        lineStyle: { color: m.color, width: 1.5 },
        itemStyle: { color: m.color },
        areaStyle: { color: hexToRgba(m.color, 0.09) },
      }],
    } as EChartsCoreOption
    return { option, showEmpty: pts.length < 2 }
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

function PowerTab({ active, onOpenInData }: {
  active: boolean
  onOpenInData?: (field: string, from: number, to: number) => void
}) {
  const { signals, history, nowMs } = useTelemetry()
  const values = usePowerMapping()
  const resolved = useMemo(() => resolveFields(signals, POWER_MAPPING), [signals])

  return (
    <div id="powerTab" className={active ? 'active' : ''}>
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