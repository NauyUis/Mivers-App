import { useCallback, useEffect, useState } from 'react'
import { loadNow, loadPending, refreshNow, toggleDone } from '../lib/vault.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PREVIEW = 2 // items shown from each group before "Show all", so every group (like Waiting) stays visible
const pad = (n) => String(n).padStart(2, '0')

function updatedLabel(iso) {
  const date = new Date(iso)
  return `Updated ${date.getDate()} ${MONTHS[date.getMonth()]}, ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// Whole days from a YYYY-MM-DD date until today.
function daysSince(day) {
  const [y, m, d] = day.split('-').map(Number)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  return Math.round((start - new Date(y, m - 1, d)) / 86400000)
}

function Row({ item, where, pending, onToggle }) {
  const done = Boolean(pending[item.id])
  const days = item.since ? daysSince(item.since) : null
  return (
    <li className={done ? 'row row-done' : 'row'}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Undo: ${item.text}` : `Done: ${item.text}`}
        className="tick"
        onClick={() => onToggle(item, where)}
      >
        {done ? '✓' : ''}
      </button>
      <span className="row-text">{item.text}</span>
      {done ? (
        <span className="row-note">syncing</span>
      ) : (
        days !== null && (
          <span className={days >= 7 ? 'age age-old' : 'age'}>
            {days <= 0 ? 'since today' : `waiting ${days} day${days === 1 ? '' : 's'}`}
          </span>
        )
      )}
    </li>
  )
}

function Section({ section, pending, onToggle, expanded, onExpand }) {
  const showTitles = section.groups.length > 1
  const hidden = section.groups.reduce((sum, group) => sum + Math.max(0, group.items.length - PREVIEW), 0)
  return (
    <>
      <div className="section-head">
        <h2 className="list-title">{section.title}</h2>
        <span className="section-count">
          {section.open} open{section.waiting ? ` · ${section.waiting} waiting` : ''}
        </span>
      </div>
      <div className="card">
        {section.groups.map((group) => {
          const items = expanded ? group.items : group.items.slice(0, PREVIEW)
          return (
            <div key={group.title}>
              {showTitles && <p className="group-title">{group.title}</p>}
              <ul className="rows">
                {items.map((item) => (
                  <Row key={item.id} item={item} where={section.title} pending={pending} onToggle={onToggle} />
                ))}
              </ul>
            </div>
          )
        })}
        {hidden > 0 && (
          <button type="button" className="more" onClick={onExpand}>
            {expanded ? 'Show less' : `Show all ${section.open}`}
          </button>
        )}
      </div>
    </>
  )
}

export default function Now({ onOpenSettings }) {
  const [now, setNow] = useState(loadNow)
  const [pending, setPending] = useState(loadPending)
  const [status, setStatus] = useState({ busy: false, problem: '', needsKey: false, offline: false })
  const [expanded, setExpanded] = useState({})

  const refresh = useCallback(async () => {
    setStatus((current) => ({ ...current, busy: true }))
    try {
      const result = await refreshNow()
      if (result.now) {
        setNow(result.now)
        setPending(result.pending)
      }
      setStatus({ busy: false, problem: '', needsKey: Boolean(result.needsKey), offline: Boolean(result.offline) })
    } catch (error) {
      setStatus({ busy: false, problem: error.message, needsKey: false, offline: false })
    }
  }, [])

  // Get the newest lists when the app opens, comes back online, or comes back to the front.
  useEffect(() => {
    refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  function onToggle(item, where) {
    setPending({ ...toggleDone(item, where) })
  }

  if (!now) {
    return (
      <section className="now">
        {status.needsKey ? (
          <div className="panel">
            <p>Connect your vault to see your lists here.</p>
            <button type="button" className="save" onClick={onOpenSettings}>
              Open Settings
            </button>
          </div>
        ) : status.problem ? (
          <p className="status status-error" role="alert">
            {status.problem}
          </p>
        ) : (
          <p className="empty">Getting your lists…</p>
        )}
      </section>
    )
  }

  const work = now.sections.filter((section) => section.kind === 'work')
  const personal = now.sections.filter((section) => section.kind !== 'work')
  const over = now.tooMuch && now.tooMuch.count > now.tooMuch.limit

  const sectionProps = (section) => ({
    section,
    pending,
    onToggle,
    expanded: Boolean(expanded[section.id]),
    onExpand: () => setExpanded((current) => ({ ...current, [section.id]: !current[section.id] })),
  })

  return (
    <section className="now">
      <div className="now-meta">
        <span>{updatedLabel(now.updated)}</span>
        <button type="button" className="text-button small-button" onClick={refresh} disabled={status.busy}>
          {status.busy ? 'Checking…' : 'Refresh'}
        </button>
      </div>
      {status.offline && <p className="status status-wait">No signal, so this is your last copy.</p>}
      {status.needsKey && <p className="status status-wait">Not connected, so this is your last copy.</p>}
      {status.problem && (
        <p className="status status-error" role="alert">
          {status.problem}
        </p>
      )}

      <div className="section-head">
        <h2 className="list-title">Top 3</h2>
        <span className="section-count">{now.top3.label}</span>
      </div>
      <div className="card">
        {now.top3.items.length === 0 ? (
          <p className="empty card-empty">No Top 3 yet. Pick them at your weekly review.</p>
        ) : (
          <ul className="rows">
            {now.top3.items.map((item) => (
              <Row key={item.id} item={item} where="Top 3" pending={pending} onToggle={onToggle} />
            ))}
          </ul>
        )}
      </div>

      {now.comingUp.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="list-title">Coming up</h2>
          </div>
          <div className="card">
            <ul className="rows">
              {now.comingUp.map((entry, index) => (
                <li key={index} className="row">
                  <span className="when">{entry.when}</span>
                  <span className="row-text">{entry.what}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {work.map((section) => (
        <Section key={section.id} {...sectionProps(section)} />
      ))}

      {personal.length > 0 && (
        <p className={over ? 'goals-line over' : 'goals-line'}>
          Personal goals: {now.tooMuch ? `${now.tooMuch.count} of ${now.tooMuch.limit}` : personal.length}
          {over ? ', more than your limit' : ''}
        </p>
      )}
      {personal.map((section) => (
        <Section key={section.id} {...sectionProps(section)} />
      ))}
    </section>
  )
}
