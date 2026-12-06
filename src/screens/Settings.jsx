import { useState } from 'react'
import { VAULT_LABEL, getKey, removeKey, setKey, testConnection } from '../lib/github.js'
import { loadCaptures, sendWaiting } from '../lib/queue.js'
import whatsNew from '../whats-new.json'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDate(day) {
  const [, m, d] = day.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

export default function Settings() {
  const [key, setKeyText] = useState(getKey)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const hasSavedKey = Boolean(getKey())
  const waiting = loadCaptures().filter((capture) => capture.status === 'waiting').length

  // The key is only kept once GitHub confirms it reaches the vault.
  async function saveAndTest() {
    const value = key.trim()
    if (!value) {
      setMessage({ tone: 'error', text: 'Paste your key first.' })
      return
    }
    setBusy(true)
    setMessage({ tone: 'info', text: 'Checking…' })
    try {
      await testConnection(value)
      setKey(value)
      setMessage({ tone: 'ok', text: 'Connected. Mivers can reach your vault ✓' })
      sendWaiting()
    } catch (error) {
      setMessage({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  function forget() {
    removeKey()
    setKeyText('')
    setMessage({ tone: 'info', text: 'Key removed from this phone.' })
  }

  return (
    <section className="settings">
      <div className="panel">
        <h2 className="panel-title">Your vault</h2>
        <p>
          Captures go to <strong>{VAULT_LABEL}</strong>, one note per day.
        </p>
        <p className="muted">
          {waiting === 0 ? 'Nothing waiting on this phone.' : `${waiting} waiting on this phone.`}
        </p>
      </div>

      <div className="panel">
        <h2 className="panel-title">GitHub key</h2>
        <p className="muted">Paste the key you made on GitHub. It stays on this phone only.</p>
        <label className="field">
          <span className="sr-only">GitHub key</span>
          <input
            type="password"
            value={key}
            onChange={(event) => setKeyText(event.target.value)}
            placeholder="Paste your key here"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <button type="button" className="save" onClick={saveAndTest} disabled={busy}>
          {busy ? 'Checking…' : 'Save and test'}
        </button>
        {hasSavedKey && (
          <button type="button" className="secondary" onClick={forget}>
            Remove key
          </button>
        )}
        {message && (
          <p className={`status status-${message.tone}`} role="status">
            {message.text}
          </p>
        )}
      </div>

      <p className="muted small">Lost this phone? Delete the key on GitHub, and nothing can reach your vault.</p>

      <div className="panel whats-new">
        <h2 className="panel-title">What's new · Mivers v{whatsNew[0].version}</h2>
        <ul className="news">
          {whatsNew.slice(0, 5).map((entry) => (
            <li key={entry.version}>
              <span className="news-meta">
                v{entry.version} · {shortDate(entry.date)}
              </span>
              {entry.changes.map((change) => (
                <span key={change} className="news-line">
                  {change}
                </span>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
