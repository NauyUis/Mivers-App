import { useState } from 'react'
import Capture from './screens/Capture.jsx'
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

// The frame: a top bar, and one screen at a time.
// New screens later (Now, Creations, AI) are added here.
export default function App() {
  const [screen, setScreen] = useState('capture')

  return (
    <div className="app">
      <header className="topbar">
        {screen === 'capture' ? (
          <>
            <h1 className="brand">Mivers</h1>
            <button type="button" className="icon-button" onClick={() => setScreen('settings')} aria-label="Settings">
              <SettingsIcon />
            </button>
          </>
        ) : (
          <>
            <button type="button" className="text-button" onClick={() => setScreen('capture')}>
              ‹ Back
            </button>
            <h1 className="title">Settings</h1>
            <span className="spacer" aria-hidden="true" />
          </>
        )}
      </header>

      <main>
        {screen === 'capture' ? <Capture onOpenSettings={() => setScreen('settings')} /> : <Settings />}
      </main>
    </div>
  )
}
