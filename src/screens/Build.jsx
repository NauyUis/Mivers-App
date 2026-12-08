import { useCallback, useEffect, useState } from 'react'
import { shortDay, updatedLabel } from '../lib/format.js'
import { loadBuild, refreshBuild } from '../lib/vault.js'

// Law 13, Built means seen: what's built in Mivers, on my phone.
const VIEWS = ['Map', 'Timeline', 'Next']
const STATUS_LABEL = { live: 'Live', building: 'Building', next: 'Next', later: 'Later', retired: 'Retired' }

function Stat({ label, value, total }) {
  const percent = total ? Math.round((value / total) * 100) : 0
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value}
        <span className="stat-total"> / {total}</span>
      </span>
      <span className="bar" aria-hidden="true">
        <span className="bar-fill" style={{ width: `${percent}%` }} />
      </span>
    </div>
  )
}

function Part({ item, note }) {
  return (
    <li className={`row part part-${item.status}`}>
      <span className={`dot dot-${item.status}`} aria-hidden="true" />
      <span className="part-text">
        <span className="part-title">{item.title}</span>
        {(note || item.what) && <span className="part-what">{note ?? item.what}</span>}
      </span>
      <span className={`chip-status chip-${item.status}`}>{STATUS_LABEL[item.status] ?? item.status}</span>
    </li>
  )
}

function MapView({ build }) {
  const [open, setOpen] = useState({ app: true })
  return (
    <>
      {build.map.map((group) => {
        const live = group.items.filter((item) => item.status === 'live').length
        const isOpen = Boolean(open[group.id])
        return (
          <div key={group.id} className="card build-group">
            <button
              type="button"
              className="group-head"
              aria-expanded={isOpen}
              onClick={() => setOpen((current) => ({ ...current, [group.id]: !current[group.id] }))}
            >
              <span className="chev" aria-hidden="true">
                {isOpen ? '▾' : '▸'}
              </span>
              <span className="group-name">{group.title}</span>
              <span className="section-count">
                {live} of {group.items.length} live
              </span>
            </button>
            {isOpen && (
              <ul className="rows">
                {group.items.map((item) => (
                  <Part key={item.id} item={item} />
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </>
  )
}

function TimelineView({ build }) {
  const [open, setOpen] = useState({})
  const days = []
  for (const item of build.timeline) {
    const last = days[days.length - 1]
    if (last && last.date === item.date) last.items.push(item)
    else days.push({ date: item.date, items: [item] })
  }
  return (
    <>
      {days.map((day) => (
        <div key={day.date} className="timeline-day">
          <h2 className="list-title">{shortDay(day.date)}</h2>
          <ul className="timeline">
            {day.items.map((item) => {
              const isOpen = Boolean(open[item.id])
              return (
                <li key={item.id} className="tl-item">
                  <button
                    type="button"
                    className="tl-head"
                    aria-expanded={item.lines.length ? isOpen : undefined}
                    disabled={item.lines.length === 0}
                    onClick={() => setOpen((current) => ({ ...current, [item.id]: !current[item.id] }))}
                  >
                    <span className={`part-chip part-chip-${item.part.toLowerCase()}`}>{item.part}</span>
                    <span className="tl-title">{item.title}</span>
                  </button>
                  {isOpen &&
                    item.lines.map((line, index) => (
                      <p key={index} className="tl-line">
                        {line}
                      </p>
                    ))}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </>
  )
}

function NextView({ build }) {
  if (build.next.length === 0) return <p className="empty">Nothing is building or next right now.</p>
  return (
    <div className="card next-card">
      <ul className="rows">
        {build.next.map((item) => (
          <Part key={item.id} item={item} note={item.group} />
        ))}
      </ul>
    </div>
  )
}

export default function Build({ onOpenSettings }) {
  const [build, setBuild] = useState(loadBuild)
  const [view, setView] = useState('Map')
  const [status, setStatus] = useState({ busy: false, problem: '', needsKey: false, offline: false })

  const refresh = useCallback(async () => {
    setStatus((current) => ({ ...current, busy: true }))
    try {
      const result = await refreshBuild()
      if (result.build) setBuild(result.build)
      setStatus({ busy: false, problem: '', needsKey: Boolean(result.needsKey), offline: Boolean(result.offline) })
    } catch (error) {
      setStatus({ busy: false, problem: error.message, needsKey: false, offline: false })
    }
  }, [])

  // Get the newest Build file when the app opens, comes back online, or comes back to the front.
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

  if (!build) {
    return (
      <section className="build">
        {status.needsKey ? (
          <div className="panel">
            <p>Connect your vault to see what's built.</p>
            <button type="button" className="save" onClick={onOpenSettings}>
              Open Settings
            </button>
          </div>
        ) : status.problem ? (
          <p className="status status-error" role="alert">
            {status.problem}
          </p>
        ) : (
          <p className="empty">Getting what's built…</p>
        )}
      </section>
    )
  }

  const summary = build.summary
  return (
    <section className="build">
      <div className="now-meta">
        <span>{updatedLabel(build.updated)}</span>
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

      <div className="stats">
        <Stat label={`App · v${summary.app.version}`} value={summary.app.live} total={summary.app.total} />
        <Stat label="Modules" value={summary.modules.live} total={summary.modules.total} />
        <Stat label="Skills" value={summary.skills.collected} total={summary.skills.total} />
      </div>

      <div className="segmented" role="tablist" aria-label="What to show">
        {VIEWS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={view === name}
            className={view === name ? 'seg seg-on' : 'seg'}
            onClick={() => setView(name)}
          >
            {name}
          </button>
        ))}
      </div>

      {view === 'Map' && <MapView build={build} />}
      {view === 'Timeline' && <TimelineView build={build} />}
      {view === 'Next' && <NextView build={build} />}
    </section>
  )
}
