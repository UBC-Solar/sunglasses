import { ALIAS_TO_LOCAL, API_BASE_URL, EVENTS_POLL_MS, PALETTE, STREAM_RETRY_MS } from './constants'
import { getState, push, pushGPS, replaceSignals, setError, setEvents, setLatestMs, setSelectedEvent, setSourceStatus } from './store'
import type { ApiEvent, ApiSignal, SignalDef, StageDef, StreamBatch, StreamGps } from './types'

function assignColors(signals: ApiSignal[]): Record<string, string> {
  const sources = [...new Set(signals.map(s => s.source).filter((s): s is string => Boolean(s)))]
  const map: Record<string, string> = {}
  sources.forEach((src, i) => { map[src] = PALETTE[i % PALETTE.length] })
  return map
}

function apiSignalToSignal(s: ApiSignal, colorMap: Record<string, string>): SignalDef {
  const src = s.source || ''
  // Local name = the Sunbeam name, unless it's a known alias (SIGNAL_ALIASES).
  const localName = ALIAS_TO_LOCAL[s.name] ?? s.name
  const help = [src && `Source: ${src}`, localName !== s.name && `Sunbeam name: ${s.name}`]
    .filter(Boolean).join(' · ')
  return {
    localName,
    sunbeamName: s.name,
    stage: src.toLowerCase(),
    label: localName,
    unit: s.unit || '',
    color: colorMap[src] || PALETTE[0],
    decimals: 1,
    // Nominal defaults for dynamically-adopted car signals — real ranges aren't
    // known until data arrives. PlotCanvas zooms into the visible data and
    // widens the domain when values exceed these bounds, so a 90 V pack still
    // plots correctly despite the 0..1 default.
    yMin: 0,
    yMax: 1,
    help,
  }
}

// One signal per local name. If a manifest reports both an alias and the local
// name itself (e.g. VehicleVelocity and VehicleSpeed), the signal Sunbeam
// already calls by the local name wins and the alias is not subscribed.
function dedupeByLocalName(signals: SignalDef[]): SignalDef[] {
  const isAlias = (s: SignalDef) => s.sunbeamName !== s.localName
  const byName = new Map<string, SignalDef>()
  for (const s of signals) {
    const existing = byName.get(s.localName)
    if (!existing || (isAlias(existing) && !isAlias(s))) byName.set(s.localName, s)
  }
  return [...byName.values()]
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

// GET a Sunbeam endpoint. Throws on a network failure, a non-2xx status, or a
// body that isn't JSON — never turns a failure into an empty result.
async function fetchJson<T>(path: string): Promise<T> {
  const url = `${API_BASE_URL}${path}`
  let res: Response
  try {
    res = await fetch(url)
  } catch (err) {
    throw new Error(`GET ${url} failed: ${errorMessage(err)}`, { cause: err })
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200)
    throw new Error(`GET ${url} → ${res.status} ${res.statusText}${body ? `: ${body}` : ''}`)
  }
  return await res.json() as T
}

// ─── EVENT LIST (polled) ─────────────────────────────────────────────────────
// GET /events is re-polled every EVENTS_POLL_MS for as long as the app runs:
// while Sunbeam is unreachable this is the retry, and once it answers this
// picks up events created after launch.

async function refreshEvents() {
  let events: ApiEvent[]
  try {
    events = await fetchJson<ApiEvent[]>('/events')
  } catch (err) {
    const message = `Can't reach Sunbeam. ${errorMessage(err)}`
    // Log once per distinct failure, not on every retry.
    if (message !== getState().errors.connection) console.error('[events]', message)
    setError('connection', message)
    return
  }
  if (getState().errors.connection) console.info('[events] Sunbeam reachable again')
  setError('connection', null)
  setEvents(events)

  const { selectedEvent } = getState()
  if (selectedEvent && !events.some(e => e.name === selectedEvent)) {
    const message = `Event "${selectedEvent}" is no longer on Sunbeam. Its stream was closed.`
    console.error('[events]', message)
    disconnectStream()
    setSelectedEvent('')
    setError('event', message)
  }
  if (!telemetrySource && getState().sourceStatus !== 'standby') setSourceStatus('standby')
  // Auto-pick the only event, but only if nothing was ever picked.
  if (selectedEvent === null && events.length === 1) onEventSelected(events[0].name)
}

// Bumped on every start/stop so a poll loop from an earlier start (e.g.
// StrictMode's mount → unmount → mount) stops instead of running twice.
let pollGeneration = 0
let pollTimer: number | null = null

function startEventPolling() {
  stopEventPolling()
  const generation = pollGeneration
  const tick = async () => {
    await refreshEvents()
    if (generation === pollGeneration) pollTimer = window.setTimeout(tick, EVENTS_POLL_MS)
  }
  tick()
}

function stopEventPolling() {
  pollGeneration++
  if (pollTimer !== null) { window.clearTimeout(pollTimer); pollTimer = null }
}

// Monotonic token so a slower, stale signals fetch never clobbers a newer event
// selection that happened while it was in flight.
let eventSelectionSeq = 0

async function onEventSelected(eventName: string) {
  const seq = ++eventSelectionSeq
  console.log('Selected event:', eventName)
  if (!eventName) return
  let apiSignals: ApiSignal[]
  try {
    apiSignals = await fetchJson<ApiSignal[]>(`/events/${encodeURIComponent(eventName)}/signals`)
  } catch (err) {
    if (seq !== eventSelectionSeq) return
    const message = `Couldn't switch to "${eventName}": ${errorMessage(err)}`
    console.error('[event]', message)
    setError('event', message)
    return
  }
  if (seq !== eventSelectionSeq) return
  console.log('Signals returned:', apiSignals)
  if (!apiSignals.length) {
    const message = `Couldn't switch to "${eventName}": Sunbeam reports no signals for that event.`
    console.error('[event]', message)
    setError('event', message)
    return
  }
  setError('event', null)

  const colorMap = assignColors(apiSignals)
  const newSignals = dedupeByLocalName(apiSignals.map(s => apiSignalToSignal(s, colorMap)))
  const newStages: StageDef[] = Object.keys(colorMap).map(src => ({
    id: src.toLowerCase(),
    label: src,
    color: colorMap[src],
  }))

  replaceSignals(newSignals, newStages)
  setSelectedEvent(eventName)
  connectStream({ resume: false })
}

// ─── LIVE STREAM (SSE) ───────────────────────────────────────────────────────
// Two kinds of stream failure:
//   - The connection drops (network error). EventSource retries on its own and
//     sends the last `id:` as Last-Event-ID, so the server resumes with no gaps.
//   - The server answers with an error status (e.g. the dev proxy's 502 while
//     Sunbeam is down, or a 404). EventSource then closes for good and never
//     retries, so this file reopens the stream after STREAM_RETRY_MS, resuming
//     from the last cursor with `since=`.
// Both are logged and shown (errors.stream) until data flows again.

let telemetrySource: EventSource | null = null
let streamRetryTimer: number | null = null
// Newest cursor received (epoch µs, from each data message's id): where a
// reopened stream resumes. Null until the first batch of the current event.
let lastCursorUs: number | null = null

function reportStreamError(message: string) {
  if (message !== getState().errors.stream) console.error('[stream]', message)
  setError('stream', message)
}

// Real Sunbeam events (pipeline v3) expose GPS as ordinary signal fields —
// LatitudeFiltered/LongitudeFiltered (smoothed/corrected position) and
// LatitudeRaw/LongitudeRaw (raw receiver fix). Filtered is preferred; Raw is
// only used if Filtered is absent/empty. The legacy transports — a dedicated
// `lat`/`lon` key inside a `data` batch or a dedicated `gps` SSE event — don't
// exist on this pipeline but are kept as last-resort fallbacks. GPS fields stay
// in the signal pipeline (for the plot tabs) while a copy feeds gpsHistory.
const GPS_KEYS = ['lat', 'lon']
const GPS_FIELD_PAIRS: Array<[string, string]> = [
  ['LatitudeFiltered', 'LongitudeFiltered'],
  ['LatitudeRaw', 'LongitudeRaw'],
  ['lat', 'lon'],
]

function gpsFieldPair(batch: StreamBatch): [string, string] | null {
  for (const [latField, lonField] of GPS_FIELD_PAIRS) {
    if (batch[latField] && batch[lonField]) return [latField, lonField]
  }
  return null
}

function extractGps(batch: StreamBatch): Array<{ t: number; lat: number; lon: number }> {
  const pair = gpsFieldPair(batch)
  if (!pair) return []
  const [latField, lonField] = pair
  const lat = batch[latField]
  const lon = batch[lonField]
  if (!lat || !lon) return []
  const n = Math.min(lat.timestamps.length, lat.values.length, lon.timestamps.length, lon.values.length)
  const out: Array<{ t: number; lat: number; lon: number }> = []
  for (let i = 0; i < n; i++) out.push({ t: lat.timestamps[i], lat: lat.values[i], lon: lon.values[i] })
  return out
}

// Sunbeam name → local name for the current subscription. Stream batches
// arrive keyed by Sunbeam names; this is the one place they are translated.
let toLocal = new Map<string, string>()

// Rekey a batch by local name. Legacy lat/lon keys pass through for GPS;
// anything else not subscribed (e.g. a deduped alias) is dropped.
function toLocalBatch(batch: StreamBatch): StreamBatch {
  const out: StreamBatch = {}
  for (const name of Object.keys(batch)) {
    const local = toLocal.get(name) ?? (GPS_KEYS.includes(name) ? name : null)
    if (local) out[local] = batch[name]
  }
  return out
}

function pushStreamBatch(raw: StreamBatch) {
  const batch = toLocalBatch(raw)
  extractGps(batch).forEach(g => pushGPS(g.t, g.lat, g.lon))
  for (const field of Object.keys(batch)) {
    if (GPS_KEYS.includes(field)) continue
    const { timestamps, values } = batch[field]
    for (let i = 0; i < timestamps.length; i++) push(field, timestamps[i], values[i])
  }
}

function disconnectStream() {
  if (streamRetryTimer !== null) { window.clearTimeout(streamRetryTimer); streamRetryTimer = null }
  if (telemetrySource) { telemetrySource.close(); telemetrySource = null }
}

// resume: true reopens after a failure, continuing from lastCursorUs. false
// starts a new event's stream, tailing from now.
function connectStream({ resume }: { resume: boolean }) {
  disconnectStream()
  if (!resume) {
    lastCursorUs = null
    setError('stream', null)
  }
  const { signals, selectedEvent } = getState()
  // Subscribe by Sunbeam name — every adopted signal, which includes LapIndex
  // when the event provides it (lap-based tabs rely on it).
  toLocal = new Map(signals.map(m => [m.sunbeamName, m.localName]))
  const names = [...toLocal.keys()]
  if (!names.length) return                             // signals= is required (422 if empty)

  setSourceStatus('connecting')
  const eventName = selectedEvent ?? ''
  const since = resume && lastCursorUs !== null ? `&since=${lastCursorUs}` : ''
  const url = `${API_BASE_URL}/events/${encodeURIComponent(eventName)}/data/stream?signals=${names.map(encodeURIComponent).join(',')}${since}`
  const source = new EventSource(url)
  telemetrySource = source

  // Data is flowing: clear any stream error and mark the source live.
  const markHealthy = () => {
    if (getState().errors.stream) {
      console.info('[stream] data flowing again')
      setError('stream', null)
    }
    if (getState().sourceStatus !== 'live') setSourceStatus('live')
  }

  source.addEventListener('meta', (e) => {
    // Sent exactly once. signal_id/unit/frequency per signal — you already got
    // units from GET /events/{event}/signals, so this is a sanity check.
    try {
      console.log('[stream] meta', JSON.parse((e as MessageEvent<string>).data))
    } catch (err) {
      reportStreamError(`Bad meta message from "${eventName}": ${errorMessage(err)}`)
    }
  })

  source.addEventListener('data', (e) => {
    const msg = e as MessageEvent<string>
    try {
      const batch = JSON.parse(msg.data) as StreamBatch
      // Sunbeam sets each data message's id to its newest sample's timestamp,
      // in epoch microseconds (data_service.stream_batches). Samples are
      // rounded to ms, so round the same way to land on the newest sample.
      const cursorUs = Number(msg.lastEventId)
      if (!msg.lastEventId || !Number.isFinite(cursorUs)) {
        throw new Error(`data message has no usable id (got ${JSON.stringify(msg.lastEventId)}), so the newest sample time is unknown`)
      }
      pushStreamBatch(batch)
      lastCursorUs = cursorUs
      setLatestMs(Math.round(cursorUs / 1000))
    } catch (err) {
      reportStreamError(`Bad data message from "${eventName}": ${errorMessage(err)}`)
      return
    }
    markHealthy()
  })

  source.addEventListener('gps', (e) => {
    try {
      const g = JSON.parse((e as MessageEvent<string>).data) as StreamGps
      if (!g.timestamps || !g.lat || !g.lon) throw new Error('gps message is missing timestamps, lat or lon')
      const n = Math.min(g.timestamps.length, g.lat.length, g.lon.length)
      for (let i = 0; i < n; i++) pushGPS(g.timestamps[i], g.lat[i], g.lon[i])
    } catch (err) {
      reportStreamError(`Bad gps message from "${eventName}": ${errorMessage(err)}`)
      return
    }
    markHealthy()
  })

  source.onerror = () => {
    if (telemetrySource !== source) return // an older stream, already replaced
    setSourceStatus('connecting')
    if (source.readyState === EventSource.CLOSED) {
      // The server answered with an error status; EventSource won't retry.
      reportStreamError(`Data stream for "${eventName}" was refused (Sunbeam down, or it rejected the request). Retrying every ${STREAM_RETRY_MS / 1000} s.`)
      telemetrySource = null
      streamRetryTimer = window.setTimeout(() => connectStream({ resume: true }), STREAM_RETRY_MS)
    } else {
      // Connection dropped; EventSource is already retrying with Last-Event-ID.
      reportStreamError(`Data stream for "${eventName}" dropped. Reconnecting…`)
    }
  }
}

export {
  disconnectStream,
  onEventSelected,
  startEventPolling,
  stopEventPolling,
}
