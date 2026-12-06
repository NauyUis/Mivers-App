// Capture: thoughts wait on the phone and land in the vault's inbox, one note per day.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installFakeBrowser } from './helpers.js'

const fake = installFakeBrowser()
const github = await import('../src/lib/github.js')
const queue = await import('../src/lib/queue.js')

const today = queue.dayOf(new Date().toISOString())
const todayPath = `00-inbox/${today} Captures.md`
const waitingCount = () => queue.loadCaptures().filter((c) => c.status === 'waiting').length
const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

test('without a key, captures wait and nothing is sent', async () => {
  queue.addCapture('Book flights for Kinabalu', 'To-do')
  const result = await queue.sendWaiting()
  assert.equal(result.needsKey, true)
  assert.equal(waitingCount(), 1)
  assert.equal(fake.calls.length, 0)
})

test('with a key, captures land in one day note, in order, with emoji and accents intact', async () => {
  github.setKey('  pretend-key  ')
  assert.equal(github.getKey(), 'pretend-key')
  await pause()
  queue.addCapture('Idea: a Now screen\nshowing my Top 3\n\nand what is coming 🏔️', 'Idea')
  await pause()
  queue.addCapture('café — accents and emoji ✓', 'Note')
  const result = await queue.sendWaiting()
  assert.equal(result.sent, 3)
  assert.equal(waitingCount(), 0)
  const note = fake.files.get(todayPath).text
  assert.ok(note.startsWith('---\nup: "[[00-inbox]]"\n'))
  assert.ok(note.includes(`> [!abstract] 📥 Captures · ${today}\n`))
  assert.ok(note.includes('after my yes.\n\n- '), 'a blank line between the header and the list')
  const lines = note.split('\n').filter((l) => l.startsWith('- '))
  assert.match(lines[0], /^- \d\d:\d\d · To-do · Book flights for Kinabalu$/)
  assert.match(lines[1], /^- \d\d:\d\d · Idea · Idea: a Now screen$/)
  assert.match(lines[2], /^- \d\d:\d\d · Note · café — accents and emoji ✓$/)
  assert.ok(note.includes('\n  showing my Top 3\n  \n  and what is coming 🏔️\n'), 'extra lines stay with their capture')
})

test('a clash with another device is retried without losing either line', async () => {
  queue.addCapture('From the phone', 'Note')
  fake.beforePut = (path) => {
    const file = fake.files.get(path)
    fake.setFile(path, file.text + '- 23:59 · Note · From the PC\n')
  }
  const result = await queue.sendWaiting()
  assert.equal(result.sent, 1)
  const note = fake.files.get(todayPath).text
  assert.ok(note.includes('- 23:59 · Note · From the PC\n'))
  assert.match(note, /· Note · From the phone\n$/)
})

test("an older capture goes to its own day's note", async () => {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const list = queue.loadCaptures()
  list.push({ id: 'old1', text: 'Written on the mountain', kind: 'Note', createdAt: yesterday.toISOString(), status: 'waiting' })
  localStorage.setItem('mivers.captures', JSON.stringify(list))
  const result = await queue.sendWaiting()
  assert.equal(result.sent, 1)
  const path = `00-inbox/${queue.dayOf(yesterday.toISOString())} Captures.md`
  assert.ok(fake.files.get(path).text.includes('· Note · Written on the mountain'))
})

test('offline captures wait, then send once back online', async () => {
  fake.nav.onLine = false
  queue.addCapture('No signal here', 'Note')
  let result = await queue.sendWaiting()
  assert.equal(result.offline, true)
  assert.equal(waitingCount(), 1)
  fake.nav.onLine = true
  result = await queue.sendWaiting()
  assert.equal(result.sent, 1)
})

test('a bad key gives a plain message and loses nothing', async () => {
  fake.authFail = true
  queue.addCapture('Will wait', 'Note')
  const result = await queue.sendWaiting()
  assert.match(result.error.message, /wrong or has expired/)
  assert.equal(waitingCount(), 1)
  await assert.rejects(github.testConnection('bad'), /wrong or has expired/)
  fake.authFail = false
  await github.testConnection('pretend-key')
})

test('only one send runs at a time', async () => {
  const before = fake.calls.filter((c) => c.startsWith('PUT')).length
  const [a, b] = [queue.sendWaiting(), queue.sendWaiting()]
  assert.equal(a, b)
  await a
  assert.equal(fake.calls.filter((c) => c.startsWith('PUT')).length, before + 1)
})

test('sent captures older than a week are cleared from the phone', async () => {
  const list = queue.loadCaptures()
  list.push({ id: 'ancient', text: 'old', kind: 'Note', createdAt: new Date(Date.now() - 9 * 864e5).toISOString(), status: 'sent' })
  localStorage.setItem('mivers.captures', JSON.stringify(list))
  queue.addCapture('Trigger a tidy-up', 'Note')
  await queue.sendWaiting()
  assert.ok(!queue.loadCaptures().some((c) => c.id === 'ancient'))
})

test('lines are added with the right spacing', () => {
  assert.equal(github.appendLines('> [!abstract] x\n> y\n', ['- a']), '> [!abstract] x\n> y\n\n- a\n')
  assert.equal(github.appendLines('---\nup: x\n---\n', ['- a']), '---\nup: x\n---\n\n- a\n')
  assert.equal(github.appendLines('- one\n\n\n', ['- two']), '- one\n- two\n')
})
