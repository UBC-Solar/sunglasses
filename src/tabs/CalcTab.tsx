import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { getState } from '../telemetry'
import { CALC_SIGNALS, LAP_SIGNAL, findSignals } from '../telemetry/signalMapping'
import type { Point, SignalDef } from '../telemetry/types'
import type { OpenInData } from './index'
import DateTimePicker from '../components/DateTimePicker'
import { EChart } from '../components/EChart'
import { miniLineOption } from '../components/charts/miniLine'
import { fmt } from '../components/charts/theme'

// The Calculations tab reports the raw values of the signals it is configured
// to show over a chosen time or lap range. No derived/calculated quantities
// are computed here — every displayed number is the direct value (start, end,
// min, max, mean) of a single signal over the range. CALC_SIGNALS names are
// looked up in the live manifest at Analyse time, so car
// events that omit a field render '—' for that signal instead of crashing.
// Nothing is shown until Analyse is clicked again.

// ─── ENGINE HELPERS ──────────────────────────────────────────────────────────
// Direct per-signal stats over the range. No cross-signal math.
function summarize(pts: Point[] | undefined): { start: number | null; end: number | null; min: number | null; max: number | null; mean: number | null } {
  if (!pts || !pts.length) return { start: null, end: null, min: null, max: null, mean: null }
  let lo = Infinity, hi = -Infinity, sum = 0
  for (const p of pts) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; sum += p.v }
  return {
    start: pts[0].v,
    end: pts[pts.length - 1].v,
    min: lo,
    max: hi,
    mean: sum / pts.length,
  }
}

// ─── RESULT MODEL ────────────────────────────────────────────────────────────
interface SignalReport {
  field: string
  start: number | null
  end: number | null
  min: number | null
  max: number | null
  mean: number | null
}

interface CalcResults {
  rangeLabel: string
  reports: SignalReport[]
  from: number
  to: number
}

// ─── BUILDING BLOCKS ─────────────────────────────────────────────────────────
function StatCard({ color, label, value, unit }: {
  color: string
  label: string
  value: string
  unit: string
}) {
  return (
    <div className="stat-card" style={{ '--card-color': color } as CSSProperties}>
      <div className="stat-card-label">{label}</div>
      <div className="stat-card-value">{value}<span className="stat-card-unit">{unit}</span></div>
    </div>
  )
}

function CalcSection({ id, title, open, onToggle, children }: {
  id: string
  title: string
  open: boolean
  onToggle: (id: string) => void
  children: ReactNode
}) {
  return (
    <div className={`calc-section${open ? ' open' : ''}`} id={`sec-${id}`}>
      <div className="calc-section-header" onClick={() => onToggle(id)}>
        <div className="calc-section-title">{title}</div>
        <svg className="calc-section-chevron" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="4 2 8 6 4 10" /></svg>
      </div>
      <div className="calc-section-body">{children}</div>
    </div>
  )
}

function MiniChart({ m, pts, onOpen }: {
  m: SignalDef
  pts: Point[]
  onOpen: () => void
}) {
  const showEmpty = pts.length < 2
  const option = useMemo(() => {
    const tA = pts.length ? pts[0].t : 0
    const tB = pts.length ? pts[pts.length - 1].t : 1
    return miniLineOption(pts, m.color, m.decimals, tA, tB)
  }, [m, pts])

  return (
    <div
      className="mini-chart-card"
      style={{ cursor: 'pointer' }}
      title={`Open ${m.label} in Data tab`}
      onClick={onOpen}
    >
      <div className="mini-chart-title">
        <span className="dot" style={{ background: m.color }}></span>
        {m.label}
        <span style={{ fontSize: 10, color: 'var(--muted)', marginLeft: 'auto' }}>{m.unit}</span>
        <span className="mini-chart-goto">↗</span>
      </div>
      <div className="mini-chart-canvas" style={{ position: 'relative' }}>
        <EChart className="mini-chart-fill" option={option} />
        {showEmpty && <div className="mini-chart-empty">No data</div>}
      </div>
    </div>
  )
}

// ─── RESULTS VIEW ────────────────────────────────────────────────────────────
function ResultsView({ results, openSections, onToggleSection, openStages, onToggleStage, onOpenInData }: {
  results: CalcResults
  openSections: Set<string>
  onToggleSection: (id: string) => void
  openStages: Set<string>
  onToggleStage: (id: string) => void
  onOpenInData?: OpenInData
}) {
  // Freeze of { signals, stages, history } at analyse time: results never
  // redraw as live data keeps arriving.
  const { signals, stages } = getState()

  const fieldPts = useMemo(() => {
    const { signals, history } = getState()
    const map = new Map<string, Point[]>()
    signals.forEach(s => {
      const h = history[s.localName]
      if (!h) return
      map.set(s.localName, h.filter(p => p.t >= results.from && p.t <= results.to))
    })
    return map
  }, [results])

  const metricFor = (field: string): SignalDef | null =>
    signals.find(s => s.localName === field) ?? null

  if (!results.reports.length) {
    return <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 12 }}>{results.rangeLabel} — no signals resolved</div>
  }

  const card = (r: SignalReport): { m: SignalDef | null; color: string; unit: string; dec: number } => {
    const m = metricFor(r.field)
    return { m, color: m?.color ?? 'var(--text)', unit: m?.unit ?? '', dec: m?.decimals ?? 1 }
  }

  return (
    <>
      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 12 }}>{results.rangeLabel}</div>

      <CalcSection id="summary" title="Signals" open={openSections.has('summary')} onToggle={onToggleSection}>
        <div className="stat-grid">
          {results.reports.map(r => {
            const { m, color, unit, dec } = card(r)
            return (
              <StatCard key={r.field} color={color} label={m?.label ?? r.field} value={fmt(r.mean, dec)} unit={unit} />
            )
          })}
        </div>
      </CalcSection>

      <CalcSection id="details" title="Start · End · Min · Max" open={openSections.has('details')} onToggle={onToggleSection}>
        <div className="stat-grid">
          {results.reports.map(r => {
            const { m, color, unit, dec } = card(r)
            return (
              <div key={r.field} className="stat-card" style={{ '--card-color': color } as CSSProperties}>
                <div className="stat-card-label">{m?.label ?? r.field}</div>
                <div className="stat-card-value">{fmt(r.start, dec)}<span className="stat-card-unit">{unit}</span></div>
                <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>
                  End {fmt(r.end, dec)} · Min {fmt(r.min, dec)} · Max {fmt(r.max, dec)}
                </div>
              </div>
            )
          })}
        </div>
      </CalcSection>

      <CalcSection id="charts" title="Time-Series Graphs" open={openSections.has('charts')} onToggle={onToggleSection}>
        <div className="chart-stages-wrap">
          {stages.map(stage => {
            const stageSignals = signals.filter(s => s.stage === stage.id)
            if (!stageSignals.length) return null
            const isOpen = openStages.has(stage.id)
            return (
              <div key={stage.id} className={`chart-stage-group${isOpen ? ' open' : ''}`} id={`csg-${stage.id}`}>
                <div className="chart-stage-header" onClick={() => onToggleStage(stage.id)}>
                  <span className="chart-stage-dot" style={{ background: stage.color }}></span>
                  <span className="chart-stage-name">{stage.label}</span>
                  <span className="chart-stage-count">{stageSignals.length}</span>
                  <svg className="chart-stage-chevron" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="4 2 8 6 4 10" /></svg>
                </div>
                <div className="chart-stage-body">
                  <div className="mini-charts-grid" id={`chartgrid-${stage.id}`}>
                    {stageSignals.map(sig => (
                      <MiniChart
                        key={sig.localName}
                        m={sig}
                        pts={fieldPts.get(sig.localName) ?? []}
                        onOpen={() => onOpenInData?.(sig.localName, results.from, results.to)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </CalcSection>
    </>
  )
}

// ─── CALC TAB ────────────────────────────────────────────────────────────────
function CalcTab({ onOpenInData, active }: {
  onOpenInData?: OpenInData
  active?: boolean
}) {
  const [mode, setMode] = useState<'time' | 'lap'>('time')
  const [lapSingle, setLapSingle] = useState(false)
  const [lapFrom, setLapFrom] = useState('1')
  const [lapTo, setLapTo] = useState('1')

  const [fromDraft, setFromDraft] = useState(() => Date.now() - 60_000)
  const [toDraft, setToDraft] = useState(() => Date.now())

  const [flash, setFlash] = useState({ from: false, to: false })
  const flashTimer = useRef(0)

  const [status, setStatus] = useState<string | null>(null)
  const statusTimer = useRef(0)

  // Whether the user has manually adjusted the time pickers. Until they do, the
  // analysed range is recomputed from the store's live now at Analyse time so a
  // long-open tab (or an event that starts streaming after mount) still targets
  // the data that actually exists instead of a stale mount-time window.
  const [rangeTouched, setRangeTouched] = useState(false)

  const [openSections, setOpenSections] = useState<Set<string>>(new Set(['summary']))
  const [openStages, setOpenStages] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<CalcResults | null>(null)

  useEffect(() => () => {
    window.clearTimeout(flashTimer.current)
    window.clearTimeout(statusTimer.current)
  }, [])

  const flashStatus = (msg: string) => {
    setStatus(msg)
    window.clearTimeout(statusTimer.current)
    statusTimer.current = window.setTimeout(() => setStatus(null), 2000)
  }

  const toggleSection = (id: string) => {
    setOpenSections(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleStage = (id: string) => {
    setOpenStages(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Resolve the time range first, then report each signal's own values over it.
  const runCalculations = () => {
    const state = getState()
    const found = findSignals(state.signals, CALC_SIGNALS)
    let f: number, t: number
    let lapRangeUsed: { min: number; max: number } | null = null

    if (mode === 'lap') {
      const lapA = parseInt(lapFrom, 10) || 1
      const lapB = lapSingle ? lapA : (parseInt(lapTo, 10) || lapA)
      const lapMin = Math.min(lapA, lapB), lapMax = Math.max(lapA, lapB)

      const lapHist = state.history[LAP_SIGNAL]
      if (!lapHist || !lapHist.length) {
        flashStatus('No lap data')
        return
      }
      const ptsInRange = lapHist.filter(p => {
        const r = Math.round(p.v)
        return r >= lapMin && r <= lapMax
      })
      if (!ptsInRange.length) {
        flashStatus('Laps not found')
        return
      }
      f = ptsInRange[0].t
      t = ptsInRange[ptsInRange.length - 1].t
      lapRangeUsed = { min: lapMin, max: lapMax }
    } else {
      // Untouched pickers mean "the last minute of data", ending at the newest sample.
      const { latestMs } = getState()
      if (!rangeTouched && latestMs === null) {
        flashStatus('No data yet')
        return
      }
      const from = rangeTouched ? fromDraft : latestMs! - 60_000
      const to = rangeTouched ? toDraft : latestMs!
      if (!rangeTouched) { setFromDraft(from); setToDraft(to) }
      if (!from || !to || from >= to) {
        setFlash({ from: true, to: true })
        window.clearTimeout(flashTimer.current)
        flashTimer.current = window.setTimeout(() => setFlash({ from: false, to: false }), 1200)
        return
      }
      f = from
      t = to
    }

    // Report the direct values of every listed signal the event reports.
    const reports: SignalReport[] = []
    for (const field of CALC_SIGNALS) {
      if (!found[field]) continue
      const pts = state.history[field].filter(p => p.t >= f && p.t <= t)
      reports.push({ field, ...summarize(pts) })
    }

    let rangeLabel: string
    if (lapRangeUsed) {
      rangeLabel = lapRangeUsed.min === lapRangeUsed.max
        ? `Lap ${lapRangeUsed.min}`
        : `Laps ${lapRangeUsed.min} – ${lapRangeUsed.max}`
    } else {
      const ts = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      rangeLabel = `${ts(new Date(f))} → ${ts(new Date(t))}`
    }

    setResults({ rangeLabel, reports, from: f, to: t })
    flashStatus('Done')
  }

  return (
    <div id="calcTab" className={active ? 'active' : ''}>
      <div className="calc-toolbar">
        <div className="calc-range-mode">
          <button className={`calc-mode-btn${mode === 'time' ? ' on' : ''}`} onClick={() => setMode('time')}>Time</button>
          <button className={`calc-mode-btn${mode === 'lap' ? ' on' : ''}`} onClick={() => setMode('lap')}>Lap</button>
        </div>

        <div className={`calc-inputs-time${mode === 'time' ? '' : ' hidden'}`}>
          <span className="ts-label">From</span>
          <DateTimePicker value={fromDraft} onChange={v => { setRangeTouched(true); setFromDraft(v) }} flash={flash.from} />
          <span className="ts-label">To</span>
          <DateTimePicker value={toDraft} onChange={v => { setRangeTouched(true); setToDraft(v) }} flash={flash.to} />
        </div>

        <div className={`calc-inputs-lap${mode === 'lap' ? '' : ' hidden'}`}>
          <span className="ts-label">Lap</span>
          <input
            className="lap-input"
            type="number"
            min={0}
            max={999}
            value={lapFrom}
            onChange={e => setLapFrom(e.target.value)}
          />
          <span className="lap-range-sep" style={lapSingle ? { display: 'none' } : undefined}>→</span>
          <input
            className="lap-input"
            type="number"
            min={0}
            max={999}
            value={lapTo}
            onChange={e => setLapTo(e.target.value)}
            style={lapSingle ? { display: 'none' } : undefined}
          />
          <button className={`lap-single-toggle${lapSingle ? ' on' : ''}`} onClick={() => setLapSingle(s => !s)}>Single lap</button>
        </div>

        <button className="ts-apply" onClick={runCalculations}>Analyse</button>
        <span className={`static-badge${status ? '' : ' hidden'}`}>{status}</span>
      </div>

      <div id="calcBody" className="calc-body">
        {!results ? (
          <div className="calc-empty">
            <div className="plot-empty-hint">Set a time range or lap and click Analyse</div>
          </div>
        ) : (
          <ResultsView
            results={results}
            openSections={openSections}
            onToggleSection={toggleSection}
            openStages={openStages}
            onToggleStage={toggleStage}
            onOpenInData={onOpenInData}
          />
        )}
      </div>
    </div>
  )
}

export default CalcTab
