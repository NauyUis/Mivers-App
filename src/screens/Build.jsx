import { useCallback, useEffect, useState } from 'react'
import { shortDay, updatedLabel } from '../lib/format.js'
import {
  NEXT_STATUS,
  addBuildIdea,
  loadBuild,
  loadPendingBuild,
  refreshBuild,
  requestBuildChange,
} from '../lib/vault.js'

// Law 13, Built means seen: what's built in Mivers, on my phone, and where I steer it.
const VIEWS = ['Map', 'Timeline', 'Next']
const STATUS_LABEL = { live: 'Live', building: 'Building', next: 'Next', later: 'Later', retired: 'Retired' }
const PROMOTE_LABEL = { later: 'Promote to Next', next: 'Start building', building: 'Mark live' }
const SHORT_GROUP = { 'Your app': 'App', 'Vault modules': 'Vault', Skills: 'Skills' }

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

// One part. Tap it to promote or retire it; the request travels through the inbox.
function Part({ item, group, note, pending, onAct }) {
  const [open, setOpen] = useState(false)
  const request = pending.parts[item.id]
  const act = (action) => {
    onAct(action, item, group)
    setOpen(false)
  }
  return (
    <li className={`row part part-${item.status}`}>
      <span className={`dot dot-${item.status}`} aria-hidden="true" />
      <span className="part-text">
        <button type="button" className="part-button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <span className="part-title">{item.title}</span>
          {(note || item.what) && <span className="part-what">{note ?? item.what}</span>}
        </button>
        {request && (
          <span className="part-sync">
            {request.action === 'retire' ? 'Retiring' : `→ ${STATUS_LABEL[request.to]}`} · syncing
          </span>
        )}
        {open && (
          <span className="part-actions">
            {request ? (
              <button type="button" className="act" onClick={() => act('cancel')}>
                Cancel request
              </button>
            ) : (
              <>
                {NEXT_STATUS[item.status] && (
                  <button type="button" className="act act-main" onClick={() => act('promote')}>
                    {PROMOTE_LABEL[item.status]}
                  </button>
                )}
                {item.status !== 'retired' && (
                  <button type="button" className="act act-quiet" onClick={() => act('retire')}>
                    Retire
                  </button>
                )}
              </>
            )}
          </span>
        )}
      </span>
      <span className={`chip-status chip-${item.status}`}>{STATUS_LABEL[item.status] ?? item.status}</span>
    </li>
  )
}

// A new idea for Mivers. It joins its group as "later" once the vault has it.
function AddIdea({ groups, onAdd }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [group, setGroup] = useState(groups[0]?.title ?? '')
  if (!open) {
    return (
      <button type="button" className="more add-button" onClick={() => setOpen(true)}>
        + Add an idea
      </button>
    )
  }
  return (
    <div className="card add-idea">
      <label className="field">
        <span className="sr-only">Your idea</span>
        <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Something Mivers could have" />
      </label>
      <div className="kinds" role="radiogroup" aria-label="Where it belongs">
        {groups.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={group === option.title}
            className={group === option.title ? 'chip chip-on' : 'chip'}
            onClick={() => setGroup(option.title)}
          >
            {SHORT_GROUP[option.title] ?? option.title}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="save"
        disabled={!text.trim()}
        onClick={() => {
          onAdd(text, group)
          setText('')
          setOpen(false)
        }}
      >
        Add as Later
      </button>
      <button type="button" className="secondary quiet" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </div>
  )
}

function MapView({ build, pending, onAct, onAdd }) {
  const [open, setOpen] = useState({ app: true })
  return (
    <>
      {build.map.map((group) => {
        const live = group.items.filter((item) => item.status === 'live').length
        const isOpen = Boolean(open[group.id])
        const adds = pending.adds.filter((request) => request.group === group.title)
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
                  <Part key={item.id} item={item} group={group.title} pending={pending} onAct={onAct} />
                ))}
                {adds.map((request) => (
                  <li key={request.captureId} className="row part part-later">
                    <span className="dot dot-later" aria-hidden="true" />
                    <span className="part-text">
                      <span className="part-title">{request.text}</span>
                      <span className="part-sync">New idea · syncing</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
      <AddIdea groups={build.map} onAdd={onAdd} />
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

function NextView({ build, pending, onAct }) {
  if (build.next.length === 0) return <p className="empty">Nothing is building or next right now.</p>
  return (
    <div className="card next-card">
      <ul className="rows">
        {build.next.map((item) => (
          <Part key={item.id} item={item} group={item.group} note={item.group} pending={pending} onAct={onAct} />
        ))}
      </ul>
    </div>
  )
}

export default function Build({ onOpenSettings }) {
  const [build, setBuild] = useState(loadBuild)
  const [pending, setPending] = useState(loadPendingBuild)
  const [view, setView] = useState('Map')
  const [status, setStatus] = useState({ busy: false, problem: '', needsKey: false, offline: false })

  const refresh = useCallback(async () => {
    setStatus((current) => ({ ...current, busy: true }))
    try {
      const result = await refreshBuild()
      if (result.build) {
        setBuild(result.build)
        setPending(result.pending)
      }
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

  const onAct = (action, item, group) => setPending({ ...requestBuildChange(action, item, group) })
  const onAdd = (text, group) => setPending({ ...addBuildIdea(text, group) })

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

      {view === 'Map' && <MapView build={build} pending={pending} onAct={onAct} onAdd={onAdd} />}
      {view === 'Timeline' && <TimelineView build={build} />}
      {view === 'Next' && <NextView build={build} pending={pending} onAct={onAct} />}
    </section>
  )
}
