import { useSourceStatus } from '../telemetry'

const LABELS: Record<string, { text: string; cls: string }> = {
  standby:    { text: 'STANDBY', cls: 'source-badge car' },
  connecting: { text: 'CONNECTING…', cls: 'source-badge car' },
  live:       { text: 'LIVE', cls: 'source-badge live' },
}

function ConnectionStatus() {
  const status = useSourceStatus()
  const { text, cls } = LABELS[status] ?? LABELS.standby

  return (
    <div className="source-toggle" title={`Solar pipeline: ${status}`}>
      <span className="source-dot" data-live={status === 'live' ? '1' : '0'}></span>
      <span className={cls}>{text}</span>
    </div>
  )
}

export { ConnectionStatus }
