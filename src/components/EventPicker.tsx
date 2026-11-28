import { onEventSelected, useTelemetry } from '../telemetry'

// Always rendered, so a missing list is visible instead of the picker vanishing.
// A failed switch is shown in ErrorBar.
function EventPicker() {
  const { selectedEvent, events, errors } = useTelemetry()

  const placeholder = events.length
    ? '— select event —'
    : errors.connection ? '— Sunbeam unreachable —' : '— no events on Sunbeam —'

  return (
    <div className="event-picker-wrap">
      <span className="event-picker-label">Event</span>
      <select
        className="event-select"
        value={selectedEvent ?? ''}
        onChange={e => onEventSelected(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {events.map(e => (
          <option key={e.name} value={e.name}>{e.name} ({e.status})</option>
        ))}
      </select>
    </div>
  )
}

export { EventPicker }
