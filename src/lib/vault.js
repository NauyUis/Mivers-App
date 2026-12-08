// What the Now screen and the Build tab show: the vault's system/now.json and system/build.json, read from GitHub.
// The last copy of each is kept on the phone, so the screens still work with no signal.
// Ticking something sends a "Done" line through the inbox; Claude ticks the real note at `process inbox`.
import { getKey, readVaultFile } from './github.js'
import { addCapture, loadCaptures, sendWaiting } from './queue.js'

const NOW_STORE = 'mivers.now'
const BUILD_STORE = 'mivers.build'
const PENDING_STORE = 'mivers.pendingDone'
const BUILD_PENDING_STORE = 'mivers.pendingBuild'

// Law 13's statuses, in order. Promote moves a part one step along.
export const NEXT_STATUS = { later: 'next', next: 'building', building: 'live' }

export function loadNow() {
  try {
    return JSON.parse(localStorage.getItem(NOW_STORE))
  } catch {
    return null
  }
}

export function loadPending() {
  try {
    return JSON.parse(localStorage.getItem(PENDING_STORE)) ?? {}
  } catch {
    return {}
  }
}

function savePending(pending) {
  localStorage.setItem(PENDING_STORE, JSON.stringify(pending))
}

// Every item id in a Now file.
function idsIn(now) {
  const ids = new Set((now?.top3?.items ?? []).map((item) => item.id))
  for (const section of now?.sections ?? []) {
    for (const group of section.groups) for (const item of group.items) ids.add(item.id)
  }
  return ids
}

// Gets the newest Now file. Ticks the vault has already filed drop off the "syncing" list.
export async function refreshNow() {
  const key = getKey()
  if (!key) return { needsKey: true }
  if (!navigator.onLine) return { offline: true }
  const now = JSON.parse(
    await readVaultFile(key, 'system/now.json', 'Your vault has no Now file yet. Ask Claude to refresh your page.'),
  )
  localStorage.setItem(NOW_STORE, JSON.stringify(now))
  const ids = idsIn(now)
  const pending = loadPending()
  for (const id of Object.keys(pending)) if (!ids.has(id)) delete pending[id]
  savePending(pending)
  return { now, pending }
}

export function loadBuild() {
  try {
    return JSON.parse(localStorage.getItem(BUILD_STORE))
  } catch {
    return null
  }
}

// Gets the newest Build file: what's built in Mivers (Law 13, Built means seen).
export async function refreshBuild() {
  const key = getKey()
  if (!key) return { needsKey: true }
  if (!navigator.onLine) return { offline: true }
  const build = JSON.parse(
    await readVaultFile(key, 'system/build.json', 'Your vault has no Build file yet. Ask Claude to refresh your page.'),
  )
  localStorage.setItem(BUILD_STORE, JSON.stringify(build))
  return { build, pending: settleBuildRequests(build) }
}

// Promote, retire and add-an-idea requests that haven't reached the Build file yet.
export function loadPendingBuild() {
  try {
    return { parts: {}, adds: [], ...JSON.parse(localStorage.getItem(BUILD_PENDING_STORE)) }
  } catch {
    return { parts: {}, adds: [] }
  }
}

function savePendingBuild(pending) {
  localStorage.setItem(BUILD_PENDING_STORE, JSON.stringify(pending))
}

// A request is settled once a Build file newer than its sent line has arrived:
// by then `process inbox` has applied it, or Luis said no to it.
function settled(request, build) {
  const capture = loadCaptures().find((c) => c.id === request.captureId)
  if (!capture) return true
  return capture.status === 'sent' && capture.sentAt < build.updated
}

function settleBuildRequests(build) {
  const pending = loadPendingBuild()
  for (const [id, request] of Object.entries(pending.parts)) if (settled(request, build)) delete pending.parts[id]
  pending.adds = pending.adds.filter((request) => !settled(request, build))
  savePendingBuild(pending)
  return pending
}

// Asks for a change from the Build tab. Like a tick, it travels through the inbox,
// and Claude applies it to the vault at `process inbox`, after Luis's yes.
export function requestBuildChange(action, item, group) {
  const pending = loadPendingBuild()
  const where = `${group} → ${item.title}`
  if (action === 'cancel') {
    delete pending.parts[item.id]
    addCapture(where, 'Undo')
  } else if (action === 'promote') {
    const to = NEXT_STATUS[item.status]
    if (!to) return pending
    const capture = addCapture(`${where}: ${item.status} → ${to}`, 'Promote')
    pending.parts[item.id] = { action, to, captureId: capture.id }
  } else if (action === 'retire') {
    const capture = addCapture(where, 'Retire')
    pending.parts[item.id] = { action, to: 'retired', captureId: capture.id }
  }
  savePendingBuild(pending)
  sendWaiting()
  return pending
}

// A new idea for Mivers: it joins its group as 💤 later.
export function addBuildIdea(text, group) {
  const pending = loadPendingBuild()
  const capture = addCapture(`${group} → ${text.trim()}`, 'Add')
  pending.adds.push({ text: text.trim(), group, captureId: capture.id })
  savePendingBuild(pending)
  sendWaiting()
  return pending
}

// Ticks (or unticks) an item: shown as done straight away, sent through the inbox.
export function toggleDone(item, where) {
  const pending = loadPending()
  const line = `${where} → ${item.text}`
  if (pending[item.id]) {
    delete pending[item.id]
    addCapture(line, 'Undo')
  } else {
    pending[item.id] = new Date().toISOString()
    addCapture(line, 'Done')
  }
  savePending(pending)
  sendWaiting()
  return pending
}
