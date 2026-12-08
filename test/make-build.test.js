// The Build tab's data: tools/make-build.mjs turns what the vault already records into build.json.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('../tools/make-build.mjs', import.meta.url))

// A tiny pretend vault, in the same shape as the real one.
function pretendVault(extra = {}) {
  const vault = mkdtempSync(join(tmpdir(), 'mivers-vault-'))
  const files = {
    'Mivers.md': '# Mivers\n',
    '01-projects/Vowalt Build/Vowalt Build.md': [
      '## Modules',
      'The tracker. ✅ live · 🔨 building · 🟡 next · 💤 later · 🗄 retired',
      '',
      '| # | Module | What it records | Where it came from | Status | Built in |',
      '|---|---|---|---|---|---|',
      '| 1 | Foundation | folders and rules | planning | ✅ | v0.2 |',
      '| 7 | Health & habits | workouts, sleep | the health spec | 🟡 next in order | |',
      '| 12 | 🧱 Agency | the agency | Map v1 | ✅ agency | v0.8 |',
      '| 15 | My own app | my phone app | the app vision | 🔨 started early | |',
      '| 8 | Money | spending | money | 💤 | |',
      '',
      '## Decisions waiting',
    ].join('\n'),
    '01-projects/Vowalt Build/Mivers app module.md': [
      '## Parts',
      '| Part | What it does | Status |',
      '|---|---|---|',
      '| Capture | type a thought | ✅ v0.1, 2 Dec |',
      '| Build tab | what is built | 🔨 |',
      '| Ask Mivers | AI answers | 💤 |',
      '',
      '## Rules',
    ].join('\n'),
    'system/Skills.md': [
      '## ✅ Collected · 1 of 2',
      '| Skill | What it does | Level | Since | Last improved |',
      '|---|---|---|---|---|',
      '| `weekly-review` | looks back | Lv 1 | 2026-12-07 | |',
      '',
      '## 🔒 Wishes · 2',
      '| Skill | What it would do | Its steps live today in | Status |',
      '|---|---|---|---|',
      '| `plan-my-day` | picks today | Planner module | 🟡 |',
      '| `whats-up` | tells me what matters | Planner module | 💤 |',
    ].join('\n'),
    'system/Changelog.md': [
      '# Changelog',
      '## v0.11 · 2026-12-07 · Law 13: Built means seen',
      '- Every build shows on my phone.',
      '## v0.11 · 2026-12-03 · Module 15: the app\'s Now screen',
      '- New file now.json.',
      '## v0.5 · 2026-09-25 · Module 2 done: Trips',
      '- All 8 trip cards.',
    ].join('\n'),
    ...extra,
  }
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(vault, rel, '..'), { recursive: true })
    writeFileSync(join(vault, rel), text)
  }
  return vault
}

function run(vault) {
  execFileSync(process.execPath, [tool, vault], { encoding: 'utf8' })
  return JSON.parse(readFileSync(join(vault, 'system/build.json'), 'utf8'))
}

test('it counts what is live, building, and collected', () => {
  const build = run(pretendVault())
  assert.deepEqual(build.summary.modules, { live: 2, building: 1, total: 5 })
  assert.deepEqual(build.summary.skills, { collected: 1, total: 3 })
  assert.equal(build.summary.app.live, 1)
  assert.equal(build.summary.app.total, 3)
  assert.match(build.summary.app.version, /^\d+\.\d+$/, 'the version is a plain number, so the screen can add its own "v"')
})

test('statuses come from the emoji, with the rest as detail', () => {
  const modules = run(pretendVault()).map.find((group) => group.id === 'modules').items
  const health = modules.find((item) => item.title.startsWith('7.'))
  assert.equal(health.status, 'next')
  assert.equal(health.detail, 'next in order')
  const agency = modules.find((item) => item.title.startsWith('12.'))
  assert.equal(agency.title, '12. Agency', 'the sealed mark is left off the title')
})

test('what is next lists building first, then next', () => {
  const next = run(pretendVault()).next.map((item) => `${item.status}: ${item.title}`)
  assert.deepEqual(next, ['building: Build tab', 'building: 15. My own app', 'next: 7. Health & habits', 'next: plan-my-day'])
})

test('a wish takes its status from the Status column, and is later without one', () => {
  const skills = run(pretendVault()).map.find((group) => group.id === 'skills').items
  assert.equal(skills.find((item) => item.title === 'plan-my-day').status, 'next')
  assert.equal(skills.find((item) => item.title === 'whats-up').status, 'later')
})

test('the timeline mixes the Changelog and What\'s new, newest first, each with its part', () => {
  const timeline = run(pretendVault()).timeline
  const law = timeline.find((item) => item.title === 'Law 13: Built means seen')
  assert.equal(law.part, 'Rules')
  assert.equal(timeline.find((item) => item.title.startsWith('Module 15')).part, 'App')
  assert.ok(timeline.some((item) => item.part === 'App' && item.version.startsWith('app v')))
  for (let i = 1; i < timeline.length; i++) assert.ok(timeline[i - 1].date >= timeline[i].date)
})

test('it refuses to write anything that looks like a phone number, email or key', () => {
  const vault = pretendVault({ 'system/Changelog.md': '## v0.11 · 2026-12-07 · Call me\n- reach me at someone@example.com\n' })
  assert.throws(() => execFileSync(process.execPath, [tool, vault], { stdio: 'pipe' }), /Command failed/)
})
