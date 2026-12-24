import type { StadiumMap } from '@maq3ad/seatmap/core'
import { useId, useMemo } from 'react'
import type { Category, Uses } from '../builder'
import { useStadiumText } from '../useStadiumText'

/** Black or white, whichever reads better on a colour somebody picked. */
function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
  return 0.3 * r + 0.59 * g + 0.11 * b > 0.5 ? '#0b1a21' : '#ffffff'
}

const middleOf = (points: string): [number, number] => {
  const all = points.split(' ').map((p) => p.split(',').map(Number))
  const mean = (axis: 0 | 1) => all.reduce((sum, p) => sum + p[axis], 0) / all.length
  return [mean(0), mean(1)]
}

/** The pitch, 105 by 68 metres around the centre spot. */
function Pitch() {
  return (
    <>
      <rect x="-54.5" y="-36" width="109" height="72" rx="1.5" fill="var(--court-grass)" />
      <path
        d="M-52.5 -34h105v68h-105zM0 -34v68M0 9.15a9.15 9.15 0 1 0 0 -18.3a9.15 9.15 0 0 0 0 18.3M-52.5 -20.16h16.5v40.32h-16.5M52.5 -20.16h-16.5v40.32h16.5"
        fill="none"
        stroke="var(--court-line)"
        strokeOpacity="0.8"
        strokeWidth="0.6"
      />
    </>
  )
}

/**
 * The stadium from above. Without `uses` it shows the shape alone. Pressing blocks here is a
 * short cut for a pointer; the list of blocks does the same for the keyboard and for small screens.
 */
export function StadiumPlan({
  map,
  uses,
  categories = [],
  label,
  onPick,
  className = '',
}: {
  map: StadiumMap
  uses?: Uses
  categories?: Category[]
  /** Left out where the text beside the plan says it all. */
  label?: string
  onPick?: (block: string) => void
  className?: string
}) {
  const { digits } = useStadiumText()
  const id = useId()
  const middles = useMemo(() => new Map(map.blocks.map((b) => [b.label, middleOf(b.points)])), [map])
  const colorOf = (block: string) => categories.find((c) => c.id === uses?.get(block)?.category)?.color

  return (
    <svg
      viewBox={map.viewBox}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`block h-auto w-full ${className}`}
      onClick={
        onPick &&
        ((event) => {
          const block = (event.target as Element).getAttribute('data-block')
          if (block) onPick(block)
        })
      }
    >
      <defs>
        <pattern id={`${id}-closed`} width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2.4" height="2.4" fill="var(--sunken)" />
          <rect width="0.8" height="2.4" fill="var(--line-strong)" />
        </pattern>
      </defs>
      <Pitch />
      {/* By place and not by name: past 99 blocks in a tier names repeat until the number is put right. */}
      {map.blocks.map((block, i) => {
        const color = uses ? colorOf(block.label) : 'var(--line-strong)'
        const away = uses?.get(block.label)?.away
        return (
          <polygon
            key={i}
            points={block.points}
            data-block={block.label}
            fill={color ?? `url(#${id}-closed)`}
            stroke={away ? 'var(--ink)' : 'var(--surface)'}
            strokeWidth={away ? 1.1 : 0.4}
            strokeDasharray={away ? '2.2 1.2' : undefined}
            strokeLinejoin="round"
            className={onPick ? 'cursor-pointer hover:opacity-80' : undefined}
          />
        )
      })}
      {/* Too small to read on a phone, where the list names every block. */}
      {uses && (
        <g className="pointer-events-none max-md:hidden" fontSize="3.6" fontWeight="600" textAnchor="middle" dominantBaseline="central">
          {map.blocks.map((block, i) => {
            const [x, y] = middles.get(block.label) ?? [0, 0]
            const color = colorOf(block.label)
            return (
              <text key={i} x={x} y={y} fill={color ? inkOn(color) : 'var(--ink)'}>
                {digits(block.label)}
              </text>
            )
          })}
        </g>
      )}
    </svg>
  )
}

/** What the dashed outline on the map means, where there is one. */
export function AwayKey({ uses }: { uses: Uses }) {
  const { s } = useStadiumText()
  if (![...uses.values()].some((use) => use.away)) return null
  return (
    <p className="mt-3 flex items-center gap-2 text-sm text-ink-2">
      <AwayMark />
      {s.map.away}
    </p>
  )
}

export function AwayMark() {
  return <span aria-hidden="true" className="size-4 flex-none rounded border-2 border-dashed border-ink" />
}
