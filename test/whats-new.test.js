// Built means seen: every version of the app has a What's new entry, in plain words.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const pkg = read('../package.json')
const news = read('../src/whats-new.json')

test("the app's version has a What's new entry at the top", () => {
  const [major, minor] = pkg.version.split('.')
  assert.equal(news[0].version, `${major}.${minor}`, "raise the version and add a What's new entry together")
})

test("What's new runs newest first, one entry per version", () => {
  const versions = news.map((entry) => entry.version)
  assert.equal(new Set(versions).size, versions.length, 'no version twice')
  for (let i = 1; i < news.length; i++) {
    assert.ok(news[i - 1].date >= news[i].date, `${news[i - 1].version} comes after ${news[i].version}`)
  }
})

test('each entry has a date and at least one change, in plain words', () => {
  for (const entry of news) {
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(entry.changes.length > 0, `v${entry.version} says what changed`)
    for (const change of entry.changes) {
      assert.ok(change.trim().length > 0)
      assert.doesNotMatch(change, /github_pat_|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, 'no keys or emails in public text')
    }
  }
})
