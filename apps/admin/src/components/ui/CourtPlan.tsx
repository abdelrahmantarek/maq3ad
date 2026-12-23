import type { Sport } from '../../features/pitches/api/types'

/** The playing area of each sport seen from above, so a column is recognised before its name is read. */
const floor: Record<Sport, string> = {
  football5: 'var(--court-grass)',
  football7: 'var(--court-grass)',
  padel: 'var(--court-blue)',
  tennis: 'var(--court-clay)',
  basketball: 'var(--court-wood)',
}

function Lines({ sport }: { sport: Sport }) {
  switch (sport) {
    case 'football5':
      return <path d="M3 3h38v22H3zM22 3v22M22 18a4 4 0 1 0 0-8 4 4 0 0 0 0 8M3 8.500a5.500 5.500 0 0 1 0 11M41 8.500a5.500 5.500 0 0 0 0 11" />
    case 'football7':
      return <path d="M3 3h38v22H3zM22 3v22M22 18.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9M3 7.500h7v13H3M3 11h3v6H3M41 7.500h-7v13h7M41 11h-3v6h3" />
    case 'padel':
      return <path d="M3 5h38v18H3zM22 3v22M10 5v18M34 5v18M10 14h24" />
    case 'tennis':
      return <path d="M3 4h38v20H3zM3 7h38M3 21h38M22 2.500v23M12.500 7v14M31.500 7v14M12.500 14h19" />
    case 'basketball':
      return <path d="M3 3h38v22H3zM22 3v22M22 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 10h8v8H3M41 10h-8v8h8M3 5.500h3a8.500 8.500 0 0 1 0 17H3M41 5.500h-3a8.500 8.500 0 0 0 0 17h3" />
  }
}

export function CourtPlan({ sport, className = 'h-7 w-11' }: { sport: Sport; className?: string }) {
  return (
    <svg viewBox="0 0 44 28" aria-hidden="true" className={`flex-none ${className}`}>
      <rect width="44" height="28" rx="3" fill={floor[sport]} />
      <g fill="none" stroke="var(--court-line)" strokeWidth="1.1" strokeOpacity="0.9">
        <Lines sport={sport} />
      </g>
    </svg>
  )
}
