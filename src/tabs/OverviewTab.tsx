import { useOverviewMapping } from '../telemetry/signalMapping'
import type { OverviewKey } from '../telemetry/signalMapping'

// NOTE: Overview renders by mapping key (speed, packVoltage, …) resolved by
// signalMapping.ts against the current signal manifest. If an event's
// manifest omits a key, its card shows '—' (plus one console warning).
function fmt(v: number | null, dec: number): string {
  return v !== null && !isNaN(v) ? v.toFixed(dec) : '—'
}

function powerFmt(v: number | null): string {
  if (v === null || isNaN(v)) return '—'
  return Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v).toString()
}

function OverviewTab() {
  const values = useOverviewMapping()
  const val = (key: OverviewKey): number | null => values[key]

  // Speed
  const spd = val('speed')

  // Battery
  const packVoltage = val('packVoltage')
  const packCurrent = val('packCurrent')

  // Power
  const pp = val('packPower')
  const mp = val('motorPower')
  const powerColor = (v: number | null) => v === null ? 'var(--text)' : v > 500 ? '#c94f3e' : v < -200 ? '#3d9e6b' : 'var(--muted)'

  // Drive state pills
  const brake = val('brake')
  const regen = mp !== null && mp < -100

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
                <div className="ov-stat-unit">V</div>
              </div>
              <div className="ov-stat">
                <div className="ov-stat-label">Current</div>
                <div className="ov-stat-val" style={{ color: '#60a5fa' }}>{fmt(packCurrent, 1)}</div>
                <div className="ov-stat-unit">A</div>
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

        </div>
      </div>
    </div>
  )
}

export default OverviewTab
