// The connection to my vault on GitHub.
// Captures go to the private Mivers repo, into 00-inbox, one note per day.

const OWNER = 'NauyUis'
const REPO = 'Mivers'
const INBOX = '00-inbox'
const API = 'https://api.github.com'
const KEY_STORE = 'mivers.githubKey'

export const VAULT_LABEL = `${REPO} → ${INBOX}`

// The key is kept in this browser only, never in the code.
export function getKey() {
  return localStorage.getItem(KEY_STORE) ?? ''
}

export function setKey(key) {
  localStorage.setItem(KEY_STORE, key.trim())
}

export function removeKey() {
  localStorage.removeItem(KEY_STORE)
}

export class GitHubError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'GitHubError'
    this.status = status
  }
}

// GitHub's answers, in plain words.
function explain(status) {
  if (status === 401) return 'GitHub says this key is wrong or has expired. Check it in Settings.'
  if (status === 403)
    return 'This key can\'t write to your vault. On GitHub, give it "Contents: Read and write" for the Mivers repo.'
  if (status === 404) return "This key can't see your Mivers repo. On GitHub, give it access to Mivers."
  return `GitHub answered with an error (${status}). It will try again later.`
}

async function call(key, path, options = {}) {
  try {
    return await fetch(API + path, {
      ...options,
      // Always ask GitHub for the newest copy, never a saved one.
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${key}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
  } catch {
    throw new GitHubError('No connection to GitHub right now. It will try again.', 0)
  }
}

// GitHub sends files as base64. These keep emoji and accents intact.
function encode(text) {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function decode(base64) {
  const binary = atob(base64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))
}

export function dayNotePath(day) {
  return `${INBOX}/${day} Captures.md`
}

// The top of a new day note in the inbox.
export function newDayNote(day) {
  return [
    '---',
    'up: "[[00-inbox]]"',
    `date: ${day}`,
    'source: Mivers app',
    '---',
    `> [!abstract] 📥 Captures · ${day}`,
    '> Sent from my phone with the Mivers app. `process inbox` files each line into its home, after my yes.',
    '',
  ].join('\n')
}

// Adds lines to the end of a note, with a blank line after the header.
export function appendLines(note, lines) {
  const trimmed = note.replace(/\s+$/, '')
  const last = trimmed.split('\n').pop() ?? ''
  const gap = last.startsWith('>') || last === '---' ? '\n\n' : '\n'
  return trimmed + gap + lines.join('\n') + '\n'
}

// Checks the key can see the vault's inbox. Writes nothing.
export async function testConnection(key) {
  const response = await call(key, `/repos/${OWNER}/${REPO}/contents/${INBOX}`)
  if (!response.ok) throw new GitHubError(explain(response.status), response.status)
}

// Reads one file from the vault on GitHub, as text. Only reads; never changes anything.
export async function readVaultFile(key, path, missing = "This file isn't in your vault yet. Ask Claude to refresh your page.") {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  const response = await call(key, `/repos/${OWNER}/${REPO}/contents/${encoded}`)
  if (response.status === 404) throw new GitHubError(missing, 404)
  if (!response.ok) throw new GitHubError(explain(response.status), response.status)
  const file = await response.json()
  return decode(file.content)
}

// Adds capture lines to that day's note, creating the note if it's the first today.
export async function appendToDayNote(key, day, lines) {
  const path = `/repos/${OWNER}/${REPO}/contents/${dayNotePath(day).split('/').map(encodeURIComponent).join('/')}`

  for (let attempt = 1; attempt <= 3; attempt++) {
    const current = await call(key, path)
    let note = newDayNote(day)
    let sha
    if (current.ok) {
      const file = await current.json()
      note = decode(file.content)
      sha = file.sha
    } else if (current.status !== 404) {
      throw new GitHubError(explain(current.status), current.status)
    }

    const saved = await call(key, path, {
      method: 'PUT',
      body: JSON.stringify({
        message: `Mivers app: ${lines.length} capture${lines.length === 1 ? '' : 's'} (${day})`,
        content: encode(appendLines(note, lines)),
        ...(sha ? { sha } : {}),
      }),
    })
    if (saved.ok) return
    // The note changed at the same moment (another device?): read it again and retry.
    if (saved.status === 409 || saved.status === 422) continue
    throw new GitHubError(explain(saved.status), saved.status)
  }

  throw new GitHubError('Your vault was busy. It will try again.', 409)
}
