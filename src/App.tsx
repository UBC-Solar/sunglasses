import { useCallback, useEffect, useState } from 'react'
import { boot, setActiveFields, shutdown } from './telemetry'
import { ErrorBar } from './components/ErrorBar'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import CalcTab from './tabs/CalcTab'
import DataTab from './tabs/DataTab'
import LapAnalysisTab from './tabs/LapAnalysisTab'
import MapTab from './tabs/MapTab'
import OverviewTab from './tabs/OverviewTab'
import PowerTab from './tabs/PowerTab'
import { TABS } from './tabs'
import type { JumpRequest, TabId } from './tabs'

function App() {
  const [tab, setTab] = useState<TabId>('overview')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [search, setSearch] = useState('')
  const [jump, setJump] = useState<JumpRequest | null>(null)

  useEffect(() => {
    boot()
    return () => shutdown()
  }, [])

  // Manual tab switches clear any pending jump so a stale range never re-applies
  // when DataTab remounts. openInDataTab (below) sets jump + tab together.
  const switchTab = useCallback((t: TabId) => {
    setJump(null)
    setTab(t)
  }, [])

  // Port of the old openInDataTab(): activate the field, freeze the data tab to
  // the requested range, then switch to it. DataTab consumes `jump` in render.
  const openInDataTab = useCallback((field: string, from: number, to: number) => {
    setActiveFields([field])
    setJump({ field, from, to })
    setTab('data')
  }, [])

  const tabDef = TABS.find(t => t.id === tab)
  if (!tabDef) throw new Error(`App: tab "${tab}" is missing from TABS`)

  return (
    <div className="shell">
      <Header activeTab={tab} onTab={switchTab} search={search} onSearch={setSearch} />
      <ErrorBar />
      <div className={`body-layout${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
        <Sidebar show={tab === 'data'} open={sidebarOpen} onToggle={() => setSidebarOpen(o => !o)} search={search} />
        <div id="mainContent">
          <ErrorBoundary key={tab} name={tabDef.label}>
            {tab === 'overview' && <OverviewTab />}
            {tab === 'data' && <DataTab jump={jump} />}
            {tab === 'map' && <MapTab />}
            {tab === 'lapanalysis' && <LapAnalysisTab />}
            {tab === 'power' && <PowerTab onOpenInData={openInDataTab} />}
          </ErrorBoundary>
          {/* Kept mounted so Calc results survive tab switches; own boundary. */}
          <ErrorBoundary name="Calculations" hidden={tab !== 'calc'}>
            <CalcTab onOpenInData={openInDataTab} active={tab === 'calc'} />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  )
}

export default App
