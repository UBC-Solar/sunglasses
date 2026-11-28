import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './lib/leaflet/leaflet.css'
import './css/dashboard.css'
import App from './App'
import { reportAppError } from './telemetry'

// Last-resort catch for errors nothing else handled (a throw in a click
// handler, a rejected promise). The browser has already logged them; this
// makes them visible in ErrorBar too.
window.addEventListener('error', e => {
  reportAppError(`Uncaught error: ${e.message}`, { alreadyLogged: true })
})
window.addEventListener('unhandledrejection', e => {
  const reason = e.reason instanceof Error ? e.reason.message : String(e.reason)
  reportAppError(`Unhandled promise rejection: ${reason}`, { alreadyLogged: true })
})

// TODO: data still scrolling back once every ~20 seconds
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)