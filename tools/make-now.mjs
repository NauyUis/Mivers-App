// Builds system/now.json in the vault: exactly what the Mivers app's Now screen shows.
// Usage: node tools/make-now.mjs <vaultPath>
//
// Reads only: Dashboard.md, today's day note in planner/, each project note in 01-projects
// (01-projects/<name>/<name>.md, status active), and trip cards in 02-areas/Hobby/Trips (status planning).
// It never reads journal/ or 02-areas/private/.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const vault = process.argv[2]
if (!vault || !existsSync(join(vault, 'Mivers.md'))) {
  console.error('usage: node tools/make-now.mjs <vaultPath>  (the folder that holds Mivers.md)')
  process.exit(1)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const now = new Date()
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

const read = (rel) => readFileSync(join(vault, rel), 'utf8').replace(/\r\n/g, '\n')

function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---/)
  const fields = {}
  if (!match) return fields
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/)
    if (kv) fields[kv[1]] = kv[2].replace(/^"|"$/g, '').trim()
  }
  return fields
}

// Markdown to plain words: links, bold, code.
function plain(text) {
  return text
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_, target) => target.split('/').pop())
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

// "noted 3 Dec" → 2026-12-03 (the most recent 3 Dec that isn't in the future).
function sinceFrom(text) {
  const match = text.match(/noted (\d{1,2}) ([A-Z][a-z]{2})/)
  if (!match || !MONTHS.includes(match[2])) return null
  let year = now.getFullYear()
  const date = new Date(year, MONTHS.indexOf(match[2]), Number(match[1]))
  if (date > now) year -= 1
  return `${year}-${pad(MONTHS.indexOf(match[2]) + 1)}-${pad(Number(match[1]))}`
}

const idOf = (...parts) => createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 10)

// Every open checkbox in a note, grouped under its nearest heading or bold label.
function openTasks(rel, text) {
  const groups = []
  let group = null
  let inCode = false
  let inComment = false
  for (const raw of text.replace(/^---\n[\s\S]*?\n---\n/, '').split('\n')) {
    const line = raw.trimEnd()
    if (line.trim().startsWith('```')) {
      inCode = !inCode
      continue
    }
    const commentMarks = (line.match(/%%/g) || []).length
    if (inComment) {
      if (commentMarks % 2 === 1) inComment = false
      continue
    }
    if (commentMarks % 2 === 1) {
      inComment = true
      continue
    }
    if (inCode) continue

    const heading = line.match(/^#{2,4}\s+(.*)$/)
    const label = line.match(/^\*\*([^*]+)\*\*\s*(\(([^)]*)\))?\s*$/)
    if (heading || label) {
      const title = plain(heading ? heading[1] : label[1]).replace(/^[^\p{L}\p{N}]+/u, '')
      group = { title, since: sinceFrom(line), items: [] }
      groups.push(group)
      continue
    }

    const task = line.match(/^\s*- \[ \] (.+)$/)
    if (task) {
      if (!group) {
        group = { title: 'To do', since: null, items: [] }
        groups.push(group)
      }
      const text = plain(task[1])
      group.items.push({ id: idOf(rel, text), text, since: sinceFrom(task[1]) || group.since })
    }
  }
  return groups
    .filter((g) => g.items.length > 0)
    .map(({ title, items }) => ({ title, items }))
}

function section(rel, title, kind) {
  const groups = openTasks(rel, read(rel))
  const open = groups.reduce((sum, g) => sum + g.items.length, 0)
  const waiting = groups
    .filter((g) => /waiting/i.test(g.title))
    .reduce((sum, g) => sum + g.items.length, 0)
  return { id: idOf(rel), title, kind, note: rel, open, waiting, groups }
}

// Sections: work first (the day job, then other sealed work), then personal goals, then planned trips.
const sections = []
const projects = readdirSync(join(vault, '01-projects'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => `01-projects/${d.name}/${d.name}.md`)
  .filter((rel) => existsSync(join(vault, rel)))
  .map((rel) => ({ rel, fm: frontmatter(read(rel)), name: rel.split('/')[1] }))
  .filter((p) => p.fm.type === 'project' && p.fm.status === 'active')
const rank = (p) => (p.fm.kind === 'job' ? 0 : p.fm.scope === 'work' ? 1 : 2)
for (const p of projects.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))) {
  sections.push(section(p.rel, p.fm.scope === 'work' ? `Work · ${p.name}` : p.name, p.fm.scope === 'work' ? 'work' : 'personal'))
}
const tripsDir = '02-areas/Hobby/Trips'
for (const file of readdirSync(join(vault, tripsDir)).filter((f) => f.endsWith('.md')).sort()) {
  const rel = `${tripsDir}/${file}`
  const fm = frontmatter(read(rel))
  if (fm.type === 'trip' && fm.status === 'planning') sections.push(section(rel, file.replace(/\.md$/, ''), 'personal'))
}

// The Dashboard: Top 3, coming up, the too-much count.
const dashboard = read('Dashboard.md')
const part = (heading) => {
  const start = dashboard.indexOf(`\n## ${heading}`)
  if (start === -1) return ''
  const rest = dashboard.slice(start + 1)
  const end = rest.indexOf('\n## ', 3)
  return end === -1 ? rest : rest.slice(0, end)
}
const numbered = (text) =>
  text
    .split('\n')
    .map((l) => l.match(/^\d+\.\s+(.+)$/))
    .filter(Boolean)
    .map((m) => plain(m[1]))
    .filter(Boolean)

let top3 = null
const dayNote = `planner/${today}.md`
if (existsSync(join(vault, dayNote))) {
  const items = numbered((read(dayNote).split('## ⭐ Top 3')[1] || '').split('\n## ')[0])
  if (items.length) top3 = { label: 'Today', items }
}
if (!top3) {
  const topPart = part('⭐ Top 3')
  const label = (topPart.match(/^\*([^*]+)\*$/m) || [])[1] || 'This week'
  top3 = { label: plain(label), items: numbered(topPart) }
}
top3.items = top3.items.map((text) => ({ id: idOf('top3', text), text }))

const comingUp = part('📆 Coming up')
  .split('\n')
  .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l) && !/^\|\s*When\s*\|/.test(l))
  .map((l) => l.split('|').slice(1, -1).map((c) => plain(c)))
  .map(([when, what, goal]) => ({ when, what, goal: goal === '(calendar)' ? '' : goal }))

const tooMuchMatch = dashboard.match(/## ⚖️ Too much\? (\d+) of (\d+)/)
const tooMuch = tooMuchMatch ? { count: Number(tooMuchMatch[1]), limit: Number(tooMuchMatch[2]) } : null

const out = {
  version: 1,
  updated: now.toISOString(),
  top3,
  comingUp,
  tooMuch,
  sections,
}

// A last guard: nothing shaped like a phone number, email, or key goes on the screen.
const json = JSON.stringify(out, null, 2)
const risky = json.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\+?6?01\d[- ]?\d{3,4}[- ]?\d{4}|github_pat_\w{20,}/)
if (risky) {
  console.error(`Stopped: something private-looking would reach the screen ("${risky[0].slice(0, 6)}…"). Nothing written.`)
  process.exit(2)
}

writeFileSync(join(vault, 'system', 'now.json'), json + '\n')
console.log(`system/now.json written · Top 3: ${top3.label} (${top3.items.length}) · coming up: ${comingUp.length}`)
for (const s of sections) console.log(`  ${s.title}: ${s.open} open${s.waiting ? `, ${s.waiting} waiting` : ''}`)
