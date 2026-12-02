import { useCallback, useEffect, useState } from 'react'
import { getKey } from '../lib/github.js'
import { addCapture, dayOf, loadCaptures, sendWaiting, subscribe, timeOf } from '../lib/queue.js'

// Work lines get sealed into the work project at `process inbox`, never mixed with personal notes.
const KINDS = ['To-do', 'Idea', 'Note', 'Work']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDay(iso) {
  const date = new Date(iso)
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

export default function Capture({ onOpenSettings }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState('Note')
  const [captures, setCaptures] = useState(loadCaptures)
  const [problem, setProblem] = useState('')
  const connected = Boolean(getKey())

  const trySend = useCallback(async () => {
    const result = await sendWaiting()
    setProblem(result.error ? result.error.message : '')
  }, [])

  // Keep the list current while captures are being sent.
  useEffect(() => subscribe(setCaptures), [])

  // Send what's waiting when the app opens, comes back online, or comes back to the front.
  useEffect(() => {
    trySend()
    const onVisible = () => {
      if (document.visibilityState === 'visible') trySend()
    }
    window.addEventListener('online', trySend)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', trySend)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [trySend])

  function save() {
    if (!text.trim()) return
    addCapture(text, kind)
    setText('')
    trySend()
  }

  // On the PC: Ctrl+Enter saves.
  function onKeyDown(event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      save()
    }
  }

  const today = dayOf(new Date().toISOString())
  const shown = captures
    .filter((capture) => capture.status === 'waiting' || dayOf(capture.createdAt) === today)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const waiting = captures.filter((capture) => capture.status === 'waiting').length

  return (
    <section className="capture">
      <textarea
        className="box"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="What's on your mind?"
        aria-label="Capture"
        rows={6}
      />

      <div className="kinds" role="radiogroup" aria-label="What is it?">
        {KINDS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={kind === option}
            className={kind === option ? 'chip chip-on' : 'chip'}
            onClick={() => setKind(option)}
          >
            {option}
          </button>
        ))}
      </div>

      <button type="button" className="save" onClick={save} disabled={!text.trim()}>
        Save
      </button>
      <p className="reminder">
        Work and personal both welcome. No full names, IDs, or passwords: this goes to GitHub. Feelings → Discord.
      </p>

      {!connected && waiting > 0 && (
        <p className="status status-wait">
          Not connected yet, so {waiting === 1 ? 'this waits' : `these ${waiting} wait`} on this phone.{' '}
          <button type="button" className="link" onClick={onOpenSettings}>
            Connect in Settings
          </button>
        </p>
      )}
      {problem && (
        <p className="status status-error" role="alert">
          {problem}
        </p>
      )}

      <h2 className="list-title">Today</h2>
      {shown.length === 0 ? (
        <p className="empty">Nothing captured yet today.</p>
      ) : (
        <ul className="list">
          {shown.map((capture) => (
            <li key={capture.id} className="item">
              <div className="item-meta">
                <span>
                  {dayOf(capture.createdAt) === today
                    ? timeOf(capture.createdAt)
                    : `${shortDay(capture.createdAt)}, ${timeOf(capture.createdAt)}`}
                </span>
                <span className="kind">{capture.kind}</span>
                <span className={`badge badge-${capture.status}`}>
                  {capture.status === 'sent' ? 'Sent ✓' : 'Waiting'}
                </span>
              </div>
              <p className="item-text">{capture.text}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
