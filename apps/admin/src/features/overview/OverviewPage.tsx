import { Segmented } from '../../components/ui/Field'
import { Page } from '../../components/ui/States'
import { useText, useTitle } from '../../lib/prefs'
import { useFilters } from '../../lib/useFilters'
import type { OverviewDays } from './api'
import { MatchesOverviewPanel } from './components/MatchesOverviewPanel'
import { PitchesOverviewPanel } from './components/PitchesOverviewPanel'

const ranges: OverviewDays[] = [7, 30, 90]

export default function OverviewPage() {
  const { t } = useText()
  useTitle(t.overview.title)
  const filters = useFilters()
  const tab = filters.get('of') === 'matches' ? 'matches' : 'pitches'
  const days = ranges.find((r) => String(r) === filters.get('days')) ?? 30
  return (
    <Page title={t.overview.title}>
      <div className="mb-5 flex flex-wrap gap-3">
        <Segmented
          label={t.overview.tabs.label}
          value={tab}
          onChange={(next) => filters.set({ of: next === 'matches' ? next : null })}
          options={(['pitches', 'matches'] as const).map((value) => ({ value, label: t.overview.tabs[value] }))}
        />
        <Segmented
          label={t.overview.range.label}
          value={days}
          onChange={(next) => filters.set({ days: next === 30 ? null : String(next) })}
          options={ranges.map((value) => ({ value, label: t.overview.range[value] }))}
        />
      </div>
      {tab === 'pitches' ? <PitchesOverviewPanel days={days} /> : <MatchesOverviewPanel days={days} />}
    </Page>
  )
}
