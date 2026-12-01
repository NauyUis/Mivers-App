// Captures wait here, on this phone, until they reach the vault.
// Nothing is lost with no signal: they're sent the next time the app is online.
import { appendToDayNote, getKey } from './github.js'

const STORE = 'mivers.captures'
const KEEP_SENT_DAYS = 7
const listeners = new Set()
let sending = null

const pad = (number) => String(number).padStart(2, '0')

// Dates and times in my own time zone.
export function dayOf(iso) {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function timeOf(iso) {
  const date = new Date(iso)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function loadCaptures() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? []
  } catch {
    return []
  }
}

function saveCaptures(captures) {
  localStorage.setItem(STORE, JSON.stringify(captures))
  for (const listener of listeners) listener(captures)
}

// Lets a screen update itself whenever the captures change.
export function subscribe(listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function addCapture(text, kind) {
  const capture = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    text: text.trim(),
    kind,
    createdAt: new Date().toISOString(),
    status: 'waiting',
  }
  saveCaptures([...loadCaptures(), capture])
  return capture
}

// How a capture looks in the day note: "- 21:14 · Idea · text".
// Extra lines are indented so they stay with their capture.
export function toLine(capture) {
  const [first, ...rest] = capture.text.split(/\r?\n/)
  return [`- ${timeOf(capture.createdAt)} · ${capture.kind} · ${first}`, ...rest.map((line) => `  ${line}`)].join('\n')
}

// Marks captures as sent, and forgets sent ones older than a week.
function markSent(ids) {
  const now = new Date()
  const cutoff = now.getTime() - KEEP_SENT_DAYS * 24 * 60 * 60 * 1000
  const captures = loadCaptures()
    .map((capture) => (ids.includes(capture.id) ? { ...capture, status: 'sent', sentAt: now.toISOString() } : capture))
    .filter((capture) => capture.status === 'waiting' || new Date(capture.createdAt).getTime() >= cutoff)
  saveCaptures(captures)
}

async function sendAll() {
  const key = getKey()
  if (!key) return { sent: 0, needsKey: true }
  if (!navigator.onLine) return { sent: 0, offline: true }

  let sent = 0
  // A few rounds, in case something was saved while sending.
  for (let round = 0; round < 3; round++) {
    const waiting = loadCaptures().filter((capture) => capture.status === 'waiting')
    if (waiting.length === 0) break

    // One save per day note, oldest day first.
    const byDay = new Map()
    for (const capture of waiting) {
      const day = dayOf(capture.createdAt)
      byDay.set(day, [...(byDay.get(day) ?? []), capture])
    }
    for (const [day, captures] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
      captures.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      await appendToDayNote(key, day, captures.map(toLine))
      markSent(captures.map((capture) => capture.id))
      sent += captures.length
    }
  }
  return { sent }
}

// Sends everything waiting. Safe to call often: only one send runs at a time.
export function sendWaiting() {
  if (!sending) {
    sending = sendAll()
      .catch((error) => ({ sent: 0, error }))
      .finally(() => {
        sending = null
      })
  }
  return sending
}
