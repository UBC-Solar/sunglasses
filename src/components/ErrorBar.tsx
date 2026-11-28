import { dismissError, useTelemetry } from '../telemetry'
import type { ErrorKind } from '../telemetry/types'

// Every active error, in full, under the header. Connection and stream errors
// clear themselves once Sunbeam recovers; the rest have a dismiss button.
const KINDS: Array<{ kind: ErrorKind; label: string; dismissible: boolean }> = [
  { kind: 'connection', label: 'Sunbeam', dismissible: false },
  { kind: 'stream', label: 'Stream', dismissible: false },
  { kind: 'event', label: 'Event', dismissible: true },
  { kind: 'data', label: 'Data', dismissible: true },
  { kind: 'app', label: 'App', dismissible: true },
]

function ErrorBar() {
  const { errors } = useTelemetry()
  const active = KINDS.filter(k => errors[k.kind])
  if (!active.length) return null

  return (
    <div className="error-bar" role="alert">
      {active.map(({ kind, label, dismissible }) => (
        <div key={kind} className="error-row">
          <span className="error-kind">{label}</span>
          <span className="error-msg">{errors[kind]}</span>
          {dismissible && (
            <button className="error-dismiss" onClick={() => dismissError(kind)} title="Dismiss">×</button>
          )}
        </div>
      ))}
    </div>
  )
}

export { ErrorBar }
