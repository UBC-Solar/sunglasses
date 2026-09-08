export type TabId = 'overview' | 'data' | 'map' | 'calc' | 'lapanalysis' | 'power'

export const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'data', label: 'Data' },
  { id: 'map', label: 'Map' },
  { id: 'calc', label: 'Calculations' },
  { id: 'lapanalysis', label: 'Lap Analysis' },
  { id: 'power', label: 'Power' },
]

// Shared across tabs: open a signal in the Data tab frozen to a range, and the
// jump request DataTab consumes to do so.
export type OpenInData = (field: string, from: number, to: number) => void

export interface JumpRequest {
  field: string
  from: number
  to: number
}