// The Build tab: it reads the vault's Build file and keeps a copy for offline (Law 13, Built means seen).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installFakeBrowser } from './helpers.js'

const fake = installFakeBrowser()
const github = await import('../src/lib/github.js')
const vault = await import('../src/lib/vault.js')
const queue = await import('../src/lib/queue.js')
const todayNote = () => fake.files.get(`00-inbox/${queue.dayOf(new Date().toISOString())} Captures.md`)?.text ?? ''

const buildFile = {
  version: 1,
  updated: '2026-12-08T00:00:00.000Z',
  summary: { app: { version: '0.7', live: 5, total: 7 }, modules: { live: 7, building: 3, total: 16 }, skills: { collected: 4, total: 12 } },
  map: [{ id: 'app', title: 'Your app', items: [{ id: 'p1', title: 'Build tab', what: 'what is built', status: 'live', detail: '' }] }],
  next: [],
  timeline: [{ id: 't1', date: '2026-12-08', version: 'app v0.7', title: 'Build tab', lines: [], part: 'App' }],
}
fake.setFile('system/build.json', JSON.stringify(buildFile))

test('without a key, it asks to connect', async () => {
  assert.deepEqual(await vault.refreshBuild(), { needsKey: true })
  assert.equal(vault.loadBuild(), null)
})

test('with a key, it reads the Build file and keeps a copy for offline', async () => {
  github.setKey('pretend-key')
  const result = await vault.refreshBuild()
  assert.equal(result.build.summary.modules.live, 7)
  assert.equal(vault.loadBuild().map[0].items[0].title, 'Build tab')
})

test('with no signal, it keeps showing the last copy', async () => {
  fake.nav.onLine = false
  assert.deepEqual(await vault.refreshBuild(), { offline: true })
  assert.equal(vault.loadBuild().summary.skills.total, 12)
  fake.nav.onLine = true
})

test('a missing Build file says so in plain words', async () => {
  fake.files.delete('system/build.json')
  await assert.rejects(vault.refreshBuild(), /no Build file yet/)
})

test('the Now file and the Build file are kept apart', async () => {
  fake.setFile('system/now.json', JSON.stringify({ top3: { items: [] }, sections: [] }))
  fake.setFile('system/build.json', JSON.stringify(buildFile))
  await vault.refreshNow()
  await vault.refreshBuild()
  assert.ok(vault.loadNow().sections)
  assert.ok(vault.loadBuild().timeline)
})

// Steering the build from the phone: every request travels through the inbox, like a tick.
const smartSorting = { id: 's9', title: 'Smart sorting', status: 'next' }
const askMivers = { id: 's10', title: 'Ask Mivers', status: 'later' }

test('promote sends one step along: next → building', async () => {
  const pending = vault.requestBuildChange('promote', smartSorting, 'Your app')
  assert.deepEqual({ action: pending.parts.s9.action, to: pending.parts.s9.to }, { action: 'promote', to: 'building' })
  await queue.sendWaiting()
  assert.match(todayNote(), /· Promote · Your app → Smart sorting: next → building\n/)
})

test('cancelling a request sends Undo and clears it', async () => {
  const pending = vault.requestBuildChange('cancel', smartSorting, 'Your app')
  assert.equal(pending.parts.s9, undefined)
  await queue.sendWaiting()
  assert.match(todayNote(), /· Undo · Your app → Smart sorting\n/)
})

test('retire sends a Retire line', async () => {
  const pending = vault.requestBuildChange('retire', askMivers, 'Your app')
  assert.equal(pending.parts.s10.to, 'retired')
  await queue.sendWaiting()
  assert.match(todayNote(), /· Retire · Your app → Ask Mivers\n/)
})

test('a live part has nothing to promote to', () => {
  const before = queue.loadCaptures().length
  vault.requestBuildChange('promote', { id: 's11', title: 'Capture', status: 'live' }, 'Your app')
  assert.equal(queue.loadCaptures().length, before)
})

test('a new idea sends an Add line and shows as syncing in its group', async () => {
  const pending = vault.addBuildIdea('  A photo wall for my trips  ', 'Your app')
  assert.deepEqual(
    pending.adds.map((add) => [add.text, add.group]),
    [['A photo wall for my trips', 'Your app']],
  )
  await queue.sendWaiting()
  assert.match(todayNote(), /· Add · Your app → A photo wall for my trips\n/)
})

test('requests settle once a newer Build file arrives, and not before', async () => {
  const older = { ...buildFile, updated: '2000-01-01T00:00:00.000Z' }
  fake.setFile('system/build.json', JSON.stringify(older))
  let result = await vault.refreshBuild()
  assert.ok(result.pending.parts.s10, 'an older file leaves the request syncing')
  assert.equal(result.pending.adds.length, 1)

  const newer = { ...buildFile, updated: new Date(Date.now() + 60_000).toISOString() }
  fake.setFile('system/build.json', JSON.stringify(newer))
  result = await vault.refreshBuild()
  assert.equal(result.pending.parts.s10, undefined)
  assert.equal(result.pending.adds.length, 0)
})
