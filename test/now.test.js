// The Now screen: it reads the vault's Now file, keeps a copy for offline, and sends ticks through the inbox.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installFakeBrowser } from './helpers.js'

const fake = installFakeBrowser()
const github = await import('../src/lib/github.js')
const vault = await import('../src/lib/vault.js')
const queue = await import('../src/lib/queue.js')

const nowFile = {
  version: 1,
  updated: '2026-12-07T00:00:00.000Z',
  top3: { label: 'This week', items: [{ id: 't1', text: 'Draft the plan' }] },
  comingUp: [],
  tooMuch: { count: 4, limit: 3 },
  sections: [
    {
      id: 's1',
      title: 'Work · EWS-EVBG',
      kind: 'work',
      note: '01-projects/EWS-EVBG/EWS-EVBG.md',
      open: 2,
      waiting: 1,
      groups: [
        { title: 'Mine', items: [{ id: 'a1', text: 'Close the alarm', since: null }] },
        { title: 'Waiting on others', items: [{ id: 'a2', text: 'VA scan signing', since: '2026-12-03' }] },
      ],
    },
  ],
}
fake.setFile('system/now.json', JSON.stringify(nowFile))
const item = nowFile.sections[0].groups[0].items[0]
const todayNote = () => fake.files.get(`00-inbox/${queue.dayOf(new Date().toISOString())} Captures.md`)?.text ?? ''

test('without a key, it asks to connect', async () => {
  assert.deepEqual(await vault.refreshNow(), { needsKey: true })
})

test('with a key, it reads the Now file and keeps a copy for offline', async () => {
  github.setKey('pretend-key')
  const result = await vault.refreshNow()
  assert.equal(result.now.top3.items[0].text, 'Draft the plan')
  assert.equal(vault.loadNow().sections[0].groups[1].items[0].since, '2026-12-03')
})

test('ticking marks it syncing and sends a Done line through the inbox', async () => {
  const pending = vault.toggleDone(item, 'Work · EWS-EVBG')
  assert.ok(pending.a1)
  await queue.sendWaiting()
  assert.match(todayNote(), /· Done · Work · EWS-EVBG → Close the alarm\n/)
})

test('ticking again sends Undo', async () => {
  const pending = vault.toggleDone(item, 'Work · EWS-EVBG')
  assert.equal(pending.a1, undefined)
  await queue.sendWaiting()
  assert.match(todayNote(), /· Undo · Work · EWS-EVBG → Close the alarm\n/)
})

test('a tick the vault has filed drops off the syncing list', async () => {
  vault.toggleDone(item, 'Work · EWS-EVBG')
  await queue.sendWaiting()
  assert.ok(vault.loadPending().a1)
  const filed = structuredClone(nowFile)
  filed.sections[0].groups[0].items = []
  fake.setFile('system/now.json', JSON.stringify(filed))
  await vault.refreshNow()
  assert.equal(vault.loadPending().a1, undefined)
})

test('with no signal, it keeps showing the last copy', async () => {
  fake.nav.onLine = false
  assert.deepEqual(await vault.refreshNow(), { offline: true })
  assert.equal(vault.loadNow().top3.items[0].text, 'Draft the plan')
  fake.nav.onLine = true
})

test('a missing Now file says so in plain words', async () => {
  fake.files.delete('system/now.json')
  await assert.rejects(vault.refreshNow(), /no Now file yet/)
})
