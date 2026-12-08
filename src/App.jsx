import { useState } from 'react'
import Build from './screens/Build.jsx'
import Capture from './screens/Capture.jsx'
import Now from './screens/Now.jsx'
import Settings from './screens/Settings.jsx'
import './styles/App.css'

function SettingsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="17" x2="20" y2="17" />
      <circle cx="9" cy="7" r="2.6" fill="currentColor" />
      <circle cx="15" cy="17" r="2.6" fill="currentColor" />
    </svg>
  )
}

function NowIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <line x1="9" y1="6" x2="20" y2="6" />
      <line x1="9" y1="12" x2="20" y2="12" />
      <line x1="9" y1="18" x2="20" y2="18" />
      <circle cx="4.5" cy="6" r="1.2" fill="currentColor" />
      <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
      <circle cx="4.5" cy="18" r="1.2" fill="currentColor" />
    </svg>
  )
}

function BuildIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="5" rx="1.2" />
      <rect x="3" y="16" width="6" height="5" rx="1.2" />
      <rect x="15" y="16" width="6" height="5" rx="1.2" />
      <path d="M12 8v4M6 16v-4h12v4" />
    </svg>
  )
}

function CaptureIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

const TABS = [
  { id: 'now', label: 'Now', Icon: NowIcon },
  { id: 'build', label: 'Build', Icon: BuildIcon },
  { id: 'capture', label: 'Capture', Icon: CaptureIcon },
]

// The frame: a top bar, one screen at a time, and the tabs at the bottom.
// New screens later (Creations, Ask Mivers) are added as tabs here.
export default function App() {
  const [screen, setScreen] = useState('now')
  const [lastTab, setLastTab] = useState('now')

  function openSettings() {
    setLastTab(screen)
    setScreen('settings')
  }

  return (
    <div className="app">
      <header className="topbar">
        {screen === 'settings' ? (
          <>
            <button type="button" className="text-button" onClick={() => setScreen(lastTab)}>
              ‹ Back
            </button>
            <h1 className="title">Settings</h1>
            <span className="spacer" aria-hidden="true" />
          </>
        ) : (
          <>
            <h1 className="brand">Mivers</h1>
            <button type="button" className="icon-button" onClick={openSettings} aria-label="Settings">
              <SettingsIcon />
            </button>
          </>
        )}
      </header>

      <main className="screen">
        {screen === 'now' && <Now onOpenSettings={openSettings} />}
        {screen === 'build' && <Build onOpenSettings={openSettings} />}
        {screen === 'capture' && <Capture onOpenSettings={openSettings} />}
        {screen === 'settings' && <Settings />}
      </main>

      {screen !== 'settings' && (
        <nav className="tabbar" aria-label="Screens">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={screen === id ? 'tab tab-on' : 'tab'}
              aria-current={screen === id ? 'page' : undefined}
              onClick={() => setScreen(id)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
