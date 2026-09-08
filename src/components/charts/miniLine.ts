import type { EChartsCoreOption } from '../EChart'
import { CHART, fmtVal, hexToRgba } from './theme'
import type { Point } from '../../telemetry/types'

// Shared declarative option for the compact single-series charts used by the
// Calc tab (MiniChart) and the Power tab (PowerRow). Y-domain auto-scales to
// the data; labels show HH:MM:SS for short windows, HH:MM for long ones.
export function miniLineOption(
  pts: Point[],
  color: string,
  decimals: number,
  xMin: number,
  xMax: number,
): EChartsCoreOption {
  let yMin = 0, yMax = 1
  if (pts.length) {
    let lo = Infinity, hi = -Infinity
    for (const p of pts) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v }
    yMin = lo; yMax = hi
    if (yMax - yMin < 1e-9) { yMin -= 1; yMax += 1 }
  }

  const showSecs = xMax - xMin < 90000
  const pad = (n: number) => String(n).padStart(2, '0')
  const clock = (val: number) => {
    const d = new Date(val)
    return showSecs
      ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
      : `${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  return {
    animation: false,
    grid: { left: 44, right: 10, top: 8, bottom: 20 },
    xAxis: {
      type: 'time',
      min: xMin,
      max: xMax,
      axisLine: { lineStyle: { color: CHART.axis, width: 1 } },
      axisTick: { show: false },
      axisLabel: {
        color: CHART.label,
        fontFamily: CHART.font,
        fontSize: CHART.fontSmall,
        formatter: clock,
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
        formatter: (val: number) => fmtVal(val, decimals),
      },
      splitLine: { show: true, lineStyle: { color: CHART.grid, width: 0.5 } },
    },
    series: [{
      type: 'line',
      data: pts.map(p => [p.t, p.v]),
      showSymbol: false,
      animation: false,
      lineStyle: { color, width: 1.5 },
      itemStyle: { color },
      areaStyle: { color: hexToRgba(color, 0.09) },
    }],
  } as EChartsCoreOption
}