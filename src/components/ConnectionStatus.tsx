import { useTelemetry } from '../telemetry'

const LABELS: Record<string, { text: string; cls: string }> = {
  standby:    { text: 'STANDBY', cls: 'source-badge car' },
  connecting: { text: 'CONNECTING…', cls: 'source-badge car' },
  live:       { text: 'LIVE', cls: 'source-badge live' },
}

function ConnectionStatus() {
  const { sourceStatus, errors } = useTelemetry()

  // An error wins over the stream state. Sunbeam unreachable first: the
  // stream can't recover until GET /events answers. Full text is in ErrorBar.
  const error = errors.connection
    ? { text: 'UNREACHABLE', message: errors.connection }
    : errors.stream ? { text: 'STREAM ERROR', message: errors.stream } : null
  if (error) {
    return (
      <div className="source-toggle" title={error.message}>
        <span className="source-dot" data-error="1"></span>
        <span className="source-badge error">{error.text}</span>
      </div>
    )
  }

  const label = LABELS[sourceStatus]
  if (!label) throw new Error(`ConnectionStatus: no label for source status "${sourceStatus}"`)

  return (
    <div className="source-toggle" title={`Solar pipeline: ${sourceStatus}`}>
      <span className="source-dot" data-live={sourceStatus === 'live' ? '1' : '0'}></span>
      <span className={label.cls}>{label.text}</span>
    </div>
  )
}

export { ConnectionStatus }
