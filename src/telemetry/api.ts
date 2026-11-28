import { ALIAS_TO_LOCAL, API_BASE_URL, PALETTE } from './constants'
import { getState, push, pushGPS, replaceSignals, setEvents, setLatestMs, setSelectedEvent, setSourceStatus } from './store'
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

async function fetchEvents(): Promise<ApiEvent[]> {
  const res = await fetch(`${API_BASE_URL}/events`)
  return res.ok ? await res.json() : []
}

async function fetchSignals(eventName: string): Promise<ApiSignal[]> {
  const res = await fetch(`${API_BASE_URL}/events/${encodeURIComponent(eventName)}/signals`)
  return res.ok ? await res.json() : []
}

async function loadEvents() {
  const events = await fetchEvents()
  setEvents(events)
  const { selectedEvent } = getState()
  if (events.length === 1) {
    onEventSelected(events[0].name)
  } else if (selectedEvent && events.some(e => e.name === selectedEvent)) {
    // Reconnect the previously selected event so the stream resumes without
    // the user having to re-pick it in the dropdown.
    onEventSelected(selectedEvent)
  } else if (selectedEvent && !events.some(e => e.name === selectedEvent)) {
    setSelectedEvent('') // remembered event no longer available — reset picker
  }
}

// Monotonic token so a slower, stale fetchSignals never clobbers a newer event
// selection (or a different source) that happened while it was in flight.
let eventSelectionSeq = 0

async function onEventSelected(eventName: string) {
  const seq = ++eventSelectionSeq
  console.log('Selected event:', eventName)
  if (!eventName) return
  const apiSignals = await fetchSignals(eventName)
  if (seq !== eventSelectionSeq) return
  console.log('Signals returned:', apiSignals)
  if (!apiSignals.length) return

  const colorMap = assignColors(apiSignals)
  const newSignals = dedupeByLocalName(apiSignals.map(s => apiSignalToSignal(s, colorMap)))
  const newStages: StageDef[] = Object.keys(colorMap).map(src => ({
    id: src.toLowerCase(),
    label: src,
    color: colorMap[src],
  }))

  replaceSignals(newSignals, newStages)
  setSelectedEvent(eventName)
  connectStream()
}

// ─── LIVE STREAM (SSE) ───────────────────────────────────────────────────────
// No client-side backfill: EventSource reconnects automatically and sends the
// server's last `id:` as Last-Event-ID, so the stream resumes without gaps or
// duplicates. Revisit only if real-car testing shows missed data on reconnect.

let telemetrySource: EventSource | null = null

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
  if (telemetrySource) { telemetrySource.close(); telemetrySource = null }
}

function connectStream() {
  disconnectStream()
  const { signals, selectedEvent } = getState()
  // Subscribe by Sunbeam name — every adopted signal, which includes LapIndex
  // when the event provides it (lap-based tabs rely on it).
  toLocal = new Map(signals.map(m => [m.sunbeamName, m.localName]))
  const names = [...toLocal.keys()]
  if (!names.length) return                             // signals= is required (422 if empty)

  const url = `${API_BASE_URL}/events/${encodeURIComponent(selectedEvent ?? '')}/data/stream?signals=${names.map(encodeURIComponent).join(',')}`
  const source = new EventSource(url)
  telemetrySource = source

  source.addEventListener('meta', (e) => {
    // Sent exactly once. signal_id/unit/frequency per signal — you already got
    // units from GET /events/{event}/signals, so this is a sanity check.
    console.log('[stream] meta', JSON.parse((e as MessageEvent<string>).data))
  })

  source.addEventListener('data', (e) => {
    const msg = e as MessageEvent<string>
    const batch = JSON.parse(msg.data) as StreamBatch
    pushStreamBatch(batch)
    // Sunbeam sets each data message's id to its newest sample's timestamp, in
    // epoch microseconds (data_service.stream_batches). Samples are rounded to
    // ms, so round the same way to land exactly on the newest stored sample.
    const cursorUs = Number(msg.lastEventId)
    if (!msg.lastEventId || !Number.isFinite(cursorUs)) {
      throw new Error(`[stream] data message has no usable id (got ${JSON.stringify(msg.lastEventId)}); can't tell the newest sample time`)
    }
    setLatestMs(Math.round(cursorUs / 1000))
    if (getState().sourceStatus !== 'live') setSourceStatus('live')
  })

  source.addEventListener('gps', (e) => {
    const g = JSON.parse((e as MessageEvent<string>).data) as StreamGps
    if (!g.timestamps || !g.lat || !g.lon) return
    const n = Math.min(g.timestamps.length, g.lat.length, g.lon.length)
    for (let i = 0; i < n; i++) pushGPS(g.timestamps[i], g.lat[i], g.lon[i])
    if (getState().sourceStatus !== 'live') setSourceStatus('live')
  })

  source.onerror = () => {
    // Do NOT write reconnect logic. EventSource retries automatically and sends
    // the last id: back as Last-Event-ID; the server resumes with no gaps/dupes.
    if (getState().sourceStatus !== 'standby') setSourceStatus('connecting')
  }
}

export {
  disconnectStream,
  loadEvents,
  onEventSelected,
}
