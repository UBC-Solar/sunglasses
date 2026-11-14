import { useTelemetry } from '../telemetry'
import { OVERVIEW_SIGNALS, findSignals, useSignalValues } from '../telemetry/signalMapping'
import type { OverviewSignal } from '../telemetry/signalMapping'
import { fmt } from '../components/charts/theme'

// NOTE: Overview reads signals by local name (VehicleSpeed, PackVoltage, …;
// see OVERVIEW_SIGNALS). If an event's manifest omits one, its card shows '—'
// (plus one console warning).
function powerFmt(v: number | null): string {
  if (v === null || isNaN(v)) return '—'
  return Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v).toString()
}

// Cell-balance colour: sub-0.1 V spread is healthy, 0.1–0.2 V is a warning,
// anything larger is a weak-cell alert.
function cellColor(d: number | null): string {
  if (d === null || isNaN(d)) return 'var(--muted)'
  if (d > 0.2) return '#c94f3e'
  if (d > 0.1) return '#c9a84c'
  return '#3d9e6b'
}

// Positive motor current = driving, negative = regen.
function motorColor(c: number | null): string {
  if (c === null || isNaN(c)) return 'var(--muted)'
  if (c < 0) return '#3d9e6b'
  if (c > 0) return '#60a5fa'
  return 'var(--muted)'
}

// "IntegratedPackPower" → "Integrated Pack Power" for card headers.
function prettify(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
}

function OverviewTab() {
  const values = useSignalValues(OVERVIEW_SIGNALS)
  const { signals } = useTelemetry()
  const val = (name: OverviewSignal): number | null => values[name]
  const sig = findSignals(signals, OVERVIEW_SIGNALS)

  // Speed
  const spd = val('VehicleSpeed')

  // Battery
  const packVoltage = val('PackVoltage')
  const packCurrent = val('PackCurrent')

  // Power
  const pp = val('PackPower')
  const mp = val('MotorPower')
  const powerColor = (v: number | null) => v === null ? 'var(--text)' : v > 500 ? '#c94f3e' : v < -200 ? '#3d9e6b' : 'var(--muted)'

  // Drive state pills
  const brake = val('BrakePressed')
  const regen = mp !== null && mp < -100

  // Solar / Array
  const arrayPower = val('ArrayPower')
  const arrayAv = val('MPPTInputVoltageA')
  const arrayAh = val('MPPTInputCurrentA')
  const arrayBv = val('MPPTInputVoltageB')
  const arrayBh = val('MPPTInputCurrentB')

  // Cells
  const maxCell = val('MaximumModuleVoltage')
  const minCell = val('MinimumModuleVoltage')
  const cellSpread = maxCell !== null && minCell !== null && !isNaN(maxCell) && !isNaN(minCell) ? maxCell - minCell : null

  // Drive / Motor
  const motorCur = val('MotorCurrent')
  const motorEff = val('MotorEfficiency')
  const throttle = val('AcceleratorPosition')
  // Accelerator position is a 0..1 fraction on car manifests; guard against a
  // 0..100 convention so the bar and readout stay sane either way.
  const throttlePct = throttle === null ? '—'
    : throttle <= 1 ? Math.round(throttle * 100).toString()
    : Math.round(throttle).toString()
  const throttleWidth = throttle === null ? '0%'
    : throttle <= 1 ? `${Math.min(100, throttle * 100)}%`
    : `${Math.min(100, throttle)}%`

  // Energy — the pipeline's accumulated pack-power integral (Wh → kWh).
  const energyInt = val('IntegratedPackPower')

  // Lap
  const lap = val('LapIndex')

  // overview tab html
  return (
    <div className="ov-tab active">
      <div className="ov-tab-inner">
        <div className="ov-layout">

          {/* 1: Speed */}
          <div className="ov-card">
            <div className="ov-card-label">Speed</div>
            <div className="ov-big">
              <span className="ov-big-val" style={{ color: '#60a5fa' }}>{fmt(spd, 1)}</span>
              <span className="ov-big-unit">m/s</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}><span>{spd !== null ? (spd * 3.6).toFixed(1) : '—'}</span> km/h</div>
          </div>

          {/* 2: Pack */}
          <div className="ov-card">
            <div className="ov-card-label">Battery</div>
            <div className="ov-row-stats">
              <div className="ov-stat">
                <div className="ov-stat-label">Voltage</div>
                <div className="ov-stat-val" style={{ color: '#60a5fa' }}>{fmt(packVoltage, 1)}</div>
                <div className="ov-stat-unit">{sig.PackVoltage?.unit || 'V'}</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">Current</div>
                <div className="ov-stat-val" style={{ color: '#60a5fa' }}>{fmt(packCurrent, 1)}</div>
                <div className="ov-stat-unit">{sig.PackCurrent?.unit || 'A'}</div>
              </div>
            </div>
          </div>

          {/* 3: Power */}
          <div className="ov-card">
            <div className="ov-card-label">Power</div>
            <div className="ov-row-stats">
              <div className="ov-stat">
                <div className="ov-stat-label">Pack</div>
                <div className="ov-stat-val" style={{ color: powerColor(pp) }}>{powerFmt(pp)}</div>
                <div className="ov-stat-unit">W</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">Motor</div>
                <div className="ov-stat-val" style={{ color: powerColor(mp) }}>{powerFmt(mp)}</div>
                <div className="ov-stat-unit">W</div>
              </div>
            </div>
            <div className="ov-pills">
              <div className={`ov-state-pill${brake ? ' active-brake' : ''}`}><span className="ov-state-dot"></span><span>Brake {brake ? 'ON' : 'OFF'}</span></div>
              <div className={`ov-state-pill${regen ? ' active-regen' : ''}`}><span className="ov-state-dot"></span><span>Regen {regen ? 'ON' : 'OFF'}</span></div>
            </div>
          </div>

          {/* 4: Solar / Array */}
          <div className="ov-card">
            <div className="ov-card-label">Solar Array</div>
            <div className="ov-big">
              <span className="ov-big-val" style={{ color: '#3d9e6b' }}>{powerFmt(arrayPower)}</span>
              <span className="ov-big-unit">W</span>
            </div>
            <div className="ov-row-stats">
              <div className="ov-stat">
                <div className="ov-stat-label">MPPT A</div>
                <div className="ov-stat-val" style={{ color: '#3d9e6b' }}>{fmt(arrayAv, 1)}</div>
                <div className="ov-stat-unit">{fmt(arrayAh, 1)} A</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">MPPT B</div>
                <div className="ov-stat-val" style={{ color: '#3d9e6b' }}>{fmt(arrayBv, 1)}</div>
                <div className="ov-stat-unit">{fmt(arrayBh, 1)} A</div>
              </div>
            </div>
          </div>

          {/* 5: Cells */}
          <div className="ov-card">
            <div className="ov-card-label">Cells</div>
            <div className="ov-row-stats">
              <div className="ov-stat">
                <div className="ov-stat-label">Max Cell</div>
                <div className="ov-stat-val" style={{ color: '#60a5fa' }}>{fmt(maxCell, 3)}</div>
                <div className="ov-stat-unit">V</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">Min Cell</div>
                <div className="ov-stat-val" style={{ color: '#60a5fa' }}>{fmt(minCell, 3)}</div>
                <div className="ov-stat-unit">V</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">Spread</div>
                <div className="ov-stat-val" style={{ color: cellColor(cellSpread) }}>{fmt(cellSpread, 3)}</div>
                <div className="ov-stat-unit">V</div>
              </div>
            </div>
          </div>

          {/* 6: Drive / Motor */}
          <div className="ov-card">
            <div className="ov-card-label">Drive</div>
            <div className="ov-row-stats">
              <div className="ov-stat">
                <div className="ov-stat-label">Motor</div>
                <div className="ov-stat-val" style={{ color: motorColor(motorCur) }}>{fmt(motorCur, 1)}</div>
                <div className="ov-stat-unit">{sig.MotorCurrent?.unit || 'A'}</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">Efficiency</div>
                <div className="ov-stat-val" style={{ color: '#c9a84c' }}>{fmt(motorEff, 1)}</div>
                <div className="ov-stat-unit">{sig.MotorEfficiency?.unit || '%'}</div>
              </div>
            </div>
            <div style={{ marginTop: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--muted)', marginBottom: 4 }}>
                <span>Throttle</span>
                <span>{throttlePct}%</span>
              </div>
              <div className="ov-progress-bar-bg"><div className="ov-progress-bar-fill" style={{ width: throttleWidth }} /></div>
            </div>
          </div>

          {/* 7: Energy */}
          <div className="ov-card">
            <div className="ov-card-label">{prettify(sig.IntegratedPackPower?.label ?? '') || 'Energy'}</div>
            <div className="ov-big">
              <span className="ov-big-val" style={{ color: '#c9a84c' }}>{energyInt !== null && !isNaN(energyInt) ? (energyInt / 1000).toFixed(1) : '—'}</span>
              <span className="ov-big-unit">kWh</span>
            </div>
          </div>

          {/* 8: Lap */}
          <div className="ov-card">
            <div className="ov-card-label">Lap</div>
            <div className="ov-big">
              <span className="ov-big-val" style={{ color: '#38bdf8' }}>{lap !== null && !isNaN(lap) ? Math.round(lap).toString() : '—'}</span>
              <span className="ov-big-unit">current</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}

export default OverviewTab