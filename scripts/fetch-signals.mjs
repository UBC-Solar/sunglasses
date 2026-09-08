// Regenerates the FIELD_KEY mapping in src/telemetry/constants.ts from the
// live Sunbeam signal manifest.
//
//   npm run fetch-signals [-- --base http://localhost:8000] [--event NAME]
//
// - Picks the first event that returns signals (default the running Sunbeam at
//   the base URL, falling back to a realtime event if present).
// - Preserves the existing field → key choices already in constants.ts. (FIELD_KEY)
// - Adds any newly-observed field with an auto-derived key (camelCase), and
//   prints those so you can review/rename them by hand.
// - Writes constants.ts and confirms the diff.
//
// This is a dev-time tool only: the app still adopts signals dynamically at
// runtime if the signal key does not exist in FIELD_KEY

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const CONSTANTS = join(ROOT, 'src/telemetry/constants.ts')

const args = process.argv.slice(2)
const baseIdx = args.indexOf('--base')
const evtIdx = args.indexOf('--event')
const BASE =
  baseIdx !== -1 && args[baseIdx + 1]
    ? args[baseIdx + 1].replace(/\/$/, '')
    : process.env.VITE_API_BASE || 'http://localhost:8000'
const EVENT = evtIdx !== -1 && args[evtIdx + 1] ? args[evtIdx + 1] : null

function die(msg) {
  console.error(`[fetch-signals] ${msg}`)
  process.exit(1)
}

// Extract the current FIELD_KEY object literal from constants.ts as a
// field → key map, so existing human choices are preserved across runs.
function readCurrentFieldKey() {
  const src = readFileSync(CONSTANTS, 'utf8')
  const m = src.match(/export const FIELD_KEY: Record<string, string> = \{([\s\S]*?)\n\}/)
  if (!m) return {}
  const out = {}
  for (const line of m[1].split('\n')) {
    const lm = line.match(/^\s*(['"])?([A-Za-z0-9_]+)\1\s*:\s*'(.*)',?\s*$/)
    if (lm) out[lm[2]] = lm[3]
  }
  return out
}

async function fetchEvents() {
  const res = await fetch(`${BASE}/events`)
  if (!res.ok) die(`GET /events failed (${res.status})`)
  return res.json()
}

async function fetchSignals(eventName) {
  const res = await fetch(`${BASE}/events/${encodeURIComponent(eventName)}/signals`)
  if (!res.ok) die(`GET /events/${eventName}/signals failed (${res.status})`)
  return res.json()
}

// camelCase: "MPPTInputVoltageA" → "mpptInputVoltageA"
function defaultKey(name) {
  if (!name) return ''
  return name.charAt(0).toLowerCase() + name.slice(1)
}

function buildFieldKeyBlock(fieldKey) {
  const lines = Object.keys(fieldKey).map(field => `  ${field}: '${fieldKey[field]}',`)
  return `export const FIELD_KEY: Record<string, string> = {\n${lines.join('\n')}\n}`
}

function writeFieldKey(fieldKey) {
  const src = readFileSync(CONSTANTS, 'utf8')
  const block = buildFieldKeyBlock(fieldKey)
  const replaced = /export const FIELD_KEY[\s\S]*?\n\}/
  if (!replaced.test(src)) die('could not locate FIELD_KEY block in constants.ts')
  const updated = src.replace(replaced, block)
  writeFileSync(CONSTANTS, updated, 'utf8')
  return updated
}

async function main() {
  let eventName = EVENT
  if (!eventName) {
    const events = await fetchEvents()
    // Prefer an ongoing/realtime event, else the first that reports signals.
    const preferred = events.find(e => /realtime|ongoing/i.test(`${e.name} ${e.status ?? ''}`)) || events[0]
    if (!preferred) die('no events found — is Sunbeam running?')
    eventName = preferred.name
  }

  const apiSignals = await fetchSignals(eventName)
  if (!Array.isArray(apiSignals) || !apiSignals.length) {
    die(`event "${eventName}" returned no signals`)
  }

  const current = readCurrentFieldKey()
  const next = {}
  const added = []
  for (const s of apiSignals) {
    const name = s.name
    if (current[name]) {
      next[name] = current[name]
    } else {
      next[name] = defaultKey(name)
      added.push(`${name}  →  '${next[name]}'`)
    }
  }

  writeFieldKey(next)

  console.log(`Fetched ${Object.keys(next).length} signals from "${eventName}" @ ${BASE}`)
  if (added.length) {
    console.log('\nAdded with auto-derived keys (review & rename in constants.ts):')
    added.forEach(a => console.log(`  ${a}`))
  } else {
    console.log('No new fields — mapping is up to date.')
  }
  console.log('\nUpdated src/telemetry/constants.ts')
}

main().catch(e => die(e.message))
