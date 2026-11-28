import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { reportAppError } from '../telemetry'

// Catches a crash while rendering a tab, so one broken tab shows its error
// instead of blanking the whole app. App keys this by tab, so switching tabs
// gives the new tab a fresh boundary. `hidden` is for a tab that stays mounted
// while another tab is shown (Calc): its crash message only shows when active.
class ErrorBoundary extends Component<{ name: string; hidden?: boolean; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // React already printed the error to the console; record the error for ErrorBar.
    reportAppError(`The ${this.props.name} tab crashed: ${error.message}`, { alreadyLogged: true })
    console.error('[app] component stack:', info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (this.props.hidden) return null
    return (
      <div className="tab-crash">
        <div className="tab-crash-title">The {this.props.name} tab crashed</div>
        <pre className="tab-crash-msg">{error.message}</pre>
        <button className="ts-apply" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    )
  }
}

export { ErrorBoundary }
