// Builds system/build.json in the vault: what the Mivers app's Build tab shows (Law 13, Built means seen).
// Usage: node tools/make-build.mjs <vaultPath> [--out <file>] [--app-note <file>]
//
// Reads only what's already written down:
// - the Modules table in 01-projects/Vowalt Build/Vowalt Build.md
// - the app's Parts table in 01-projects/Vowalt Build/Mivers app module.md
// - the skill collection in system/Skills.md
// - the vault's system/Changelog.md, and the app's own src/whats-new.json
// It never reads journal/ or 02-areas/private/.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const vault = args[0]
const option = (name) => {
  const at = args.indexOf(name)
  return at === -1 ? null : args[at + 1]
}
if (!vault || !existsSync(join(vault, 'Mivers.md'))) {
  console.error('usage: node tools/make-build.mjs <vaultPath> [--out <file>] [--app-note <file>]')
  process.exit(1)
}

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
const readVault = (rel) => read(join(vault, rel))
const idOf = (...parts) => createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 10)

// Markdown to plain words.
const plain = (text) =>
  text
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_, target) => target.split('/').pop())
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

// The status words of Law 13, from the emoji that starts a status cell.
const STATUSES = [
  ['✅', 'live'],
  ['🔨', 'building'],
  ['🟡', 'next'],
  ['💤', 'later'],
  ['🗄', 'retired'],
]
function status(cell) {
  const text = cell.trim()
  for (const [mark, word] of STATUSES) {
    if (text.startsWith(mark)) return { status: word, detail: plain(text.slice(mark.length).replace(/^️/, '')) }
  }
  return { status: 'later', detail: plain(text) }
}

// The rows of the first table under a heading, as arrays of cells (header and divider left out).
function tableUnder(text, heading) {
  // The heading may be the note's very first line, so look for it after a leading newline.
  const at = ('\n' + text).indexOf(`\n## ${heading}`)
  if (at === -1) return []
  const rows = []
  let seenTable = false
  for (const line of text.slice(at).split('\n').slice(1)) {
    if (line.startsWith('## ')) break
    if (!line.startsWith('|')) {
      if (seenTable) break
      continue
    }
    seenTable = true
    rows.push(line.split('|').slice(1, -1).map((cell) => cell.trim()))
  }
  return rows.slice(2)
}

// 1. The app's parts (Mivers app module note).
const appNotePath = option('--app-note') ?? join(vault, '01-projects/Vowalt Build/Mivers app module.md')
const appParts = existsSync(appNotePath)
  ? tableUnder(read(appNotePath), 'Parts').map(([part, what, cell]) => {
      const { status: word, detail } = status(cell ?? '')
      return { id: idOf('app', part), title: plain(part), what: plain(what ?? ''), status: word, detail }
    })
  : []

// 2. The vault's modules (Vowalt Build).
const modules = tableUnder(readVault('01-projects/Vowalt Build/Vowalt Build.md'), 'Modules').map(
  ([number, name, what, , cell, builtIn]) => {
    const { status: word, detail } = status(cell ?? '')
    return {
      id: idOf('module', number),
      title: `${number}. ${plain(name).replace(/^🧱\s*/, '')}`,
      what: plain(what ?? ''),
      status: word,
      detail: [detail, builtIn ? plain(builtIn) : ''].filter(Boolean).join(' · '),
    }
  },
)

// 3. The skill collection.
const skillsText = readVault('system/Skills.md')
const collected = tableUnder(skillsText, '✅ Collected').map(([name, what, level, since]) => ({
  id: idOf('skill', name),
  title: plain(name),
  what: plain(what ?? ''),
  status: 'live',
  detail: [plain(level ?? ''), since ? `since ${plain(since)}` : ''].filter(Boolean).join(' · '),
}))
// A wish's status comes from its optional Status column (💤 later by default, 🟡 next once promoted).
const wishes = tableUnder(skillsText, '🔒 Wishes').map(([name, what, , cell]) => ({
  id: idOf('skill', name),
  title: plain(name),
  what: plain(what ?? ''),
  status: cell ? status(cell).status : 'later',
  detail: 'wish',
}))

// 4. The timeline: the vault's Changelog and the app's What's new, newest first.
const partOf = (title) =>
  /\bapp\b|now screen/i.test(title) ? 'App' : /skill/i.test(title) ? 'Skills' : /\blaw|rules?\b/i.test(title) ? 'Rules' : 'Vault'
const changelog = []
let entry = null
for (const line of readVault('system/Changelog.md').split('\n')) {
  const heading = line.match(/^## (v[\d.]+) · (\d{4}-\d{2}-\d{2})(?: · (.+))?$/)
  if (heading) {
    entry = { date: heading[2], version: heading[1], title: plain(heading[3] ?? 'Changes'), lines: [] }
    entry.part = partOf(entry.title)
    changelog.push(entry)
  } else if (entry && line.startsWith('- ')) {
    entry.lines.push(plain(line.slice(2)))
  }
}
const whatsNewPath = new URL('../src/whats-new.json', import.meta.url)
const appNews = JSON.parse(readFileSync(whatsNewPath, 'utf8')).map((news) => ({
  date: news.date,
  version: `app v${news.version}`,
  title: news.changes[0],
  lines: news.changes.slice(1),
  part: 'App',
}))
const timeline = [...changelog, ...appNews]
  .map((item) => ({ id: idOf('timeline', item.date, item.version, item.title), ...item }))
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 40)

// The summary, the map, and what's next.
const count = (items, word) => items.filter((item) => item.status === word).length
const map = [
  { id: 'app', title: 'Your app', items: appParts },
  { id: 'modules', title: 'Vault modules', items: modules },
  { id: 'skills', title: 'Skills', items: [...collected, ...wishes] },
]
const order = { building: 0, next: 1 }
const next = map
  .flatMap((group) => group.items.filter((item) => item.status in order).map((item) => ({ ...item, group: group.title })))
  .sort((a, b) => order[a.status] - order[b.status])

const out = {
  version: 1,
  updated: new Date().toISOString(),
  summary: {
    app: { version: appNews[0]?.version.replace(/^app v/, '') ?? '', live: count(appParts, 'live'), total: appParts.length },
    modules: { live: count(modules, 'live'), building: count(modules, 'building'), total: modules.length },
    skills: { collected: collected.length, total: collected.length + wishes.length },
  },
  map,
  next,
  timeline,
}

// A last guard: nothing shaped like a phone number, email or key goes on the screen.
const json = JSON.stringify(out, null, 2)
const risky = json.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\+?6?01\d[- ]?\d{3,4}[- ]?\d{4}|github_pat_\w{20,}/)
if (risky) {
  console.error(`Stopped: something private-looking would reach the screen ("${risky[0].slice(0, 6)}…"). Nothing written.`)
  process.exit(2)
}

const outPath = option('--out') ?? join(vault, 'system', 'build.json')
writeFileSync(outPath, json + '\n')
const s = out.summary
console.log(`build.json written to ${outPath}`)
console.log(`  app ${s.app.version}: ${s.app.live} of ${s.app.total} parts live`)
console.log(`  modules: ${s.modules.live} live, ${s.modules.building} building, of ${s.modules.total}`)
console.log(`  skills: ${s.skills.collected} of ${s.skills.total} collected`)
console.log(`  next: ${next.length} items · timeline: ${timeline.length} entries`)
