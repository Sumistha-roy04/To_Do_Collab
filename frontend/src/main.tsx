import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { initMonitoring, Sentry } from './lib/monitoring'
import './index.css'

initMonitoring()

function CrashScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <p className="text-lg font-semibold">Something went wrong.</p>
      <button className="btn-primary px-4 py-2 text-sm" onClick={() => window.location.reload()}>Reload</button>
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary fallback={<CrashScreen />}>
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>,
)
