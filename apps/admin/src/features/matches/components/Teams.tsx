import { useText } from '../../../lib/prefs'
import type { PanelMatch, Team } from '../api'

function Colours({ team }: { team: Team }) {
  return (
    <span aria-hidden="true" className="flex size-4 flex-none overflow-hidden rounded-full border border-line-strong">
      {team.colors.map((colour, i) => (
        <span key={i} className="h-full flex-1" style={{ background: colour }} />
      ))}
    </span>
  )
}

export function Teams({ match, className = '' }: { match: Pick<PanelMatch, 'home' | 'away'>; className?: string }) {
  const { of } = useText()
  return (
    <span className={`grid gap-0.5 font-semibold ${className}`}>
      {[match.home, match.away].map((team) => (
        <span key={team.id} className="flex items-center gap-2">
          <Colours team={team} />
          {of(team.name)}
        </span>
      ))}
    </span>
  )
}
