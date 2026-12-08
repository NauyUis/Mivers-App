// The Build tab: it reads the vault's Build file and keeps a copy for offline (Law 13, Built means seen).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installFakeBrowser } from './helpers.js'

const fake = installFakeBrowser()
const github = await import('../src/lib/github.js')
const vault = await import('../src/lib/vault.js')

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
