import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useText } from '../../lib/prefs'
import { labelled, ticksFor } from './scale'

export type Bar = { key: string; /** Under the axis. */ tick: string; /** In the tooltip and the table. */ label: string; value: number }

/** How many labels stand side by side under the bars, by the width and the letters they really have. */
function useRoom(bars: Bar[]) {
  const axis = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(5)
  useLayoutEffect(() => {
    const row = axis.current
    if (!row) return
    const measure = () => {
      const labels = [...row.querySelectorAll<HTMLElement>('[data-tick]')].map((label) => label.offsetWidth)
      const gap = parseFloat(getComputedStyle(row).fontSize)
      setRoom(Math.min(5, Math.max(1, Math.floor(row.clientWidth / (Math.max(...labels, 1) + gap)))))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(row)
    return () => watch.disconnect()
  }, [bars.length])
  return { axis, room }
}

/**
 * One measure over days or hours. The nearest bar answers to the pointer or to the arrow keys,
 * and the same numbers are available as a table.
 */
export function Bars({
  title,
  unit,
  head,
  bars,
  format,
  axis = format,
  show = format,
}: {
  title: string
  /** What the numbers are, said once beside the title and not on the axis. */
  unit?: ReactNode
  /** Names of the two columns of the table. */
  head: [string, string]
  bars: Bar[]
  /** In words, for whoever hears the chart. */
  format: (value: number) => string
  axis?: (value: number) => string
  /** In the tooltip and the table. */
  show?: (value: number) => ReactNode
}) {
  const { t, lang } = useText()
  const id = useId()
  const { axis: axisRow, room } = useRoom(bars)
  const [active, setActive] = useState<number | null>(null)
  const ticks = ticksFor(Math.max(0, ...bars.map((b) => b.value)))
  const top = ticks[ticks.length - 1]
  const shows = labelled(bars.length, room)
  // Many thin bars: the label starts under its bar, so the last one does not run out of the chart.
  const centred = bars.length <= 12
  const focus = active === null ? null : bars[active]

  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const along = (event.clientX - box.left) / box.width
    const share = lang === 'ar' ? 1 - along : along
    setActive(Math.min(bars.length - 1, Math.max(0, Math.floor(share * bars.length))))
  }
  function onKeyDown(event: KeyboardEvent) {
    const forward = lang === 'ar' ? 'ArrowLeft' : 'ArrowRight'
    const back = lang === 'ar' ? 'ArrowRight' : 'ArrowLeft'
    const now = active ?? -1
    const next =
      event.key === forward ? now + 1 : event.key === back ? now - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? bars.length - 1 : null
    if (next === null) return
    event.preventDefault()
    setActive(Math.min(bars.length - 1, Math.max(0, next)))
  }

  return (
    <figure className="min-w-0">
      <figcaption id={id} className="mb-3 font-semibold">
        {title}
        {unit && <span className="font-normal text-ink-2"> ({unit})</span>}
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div data-axis="" className="relative text-xs text-muted" aria-hidden="true">
          {/* The labels hang over the lines; unseen copies of them make the column as wide as the widest. */}
          {ticks.map((tick) => (
            <span key={tick} className="invisible block h-0 whitespace-nowrap tabular">
              {axis(tick)}
            </span>
          ))}
          {ticks.map((tick) => (
            <span key={tick} className="absolute end-0 translate-y-1/2 whitespace-nowrap tabular" style={{ bottom: `${(tick / top) * 100}%` }}>
              {axis(tick)}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-labelledby={id}
          aria-valuemin={1}
          aria-valuemax={bars.length}
          aria-valuenow={(active ?? 0) + 1}
          aria-valuetext={focus ? `${focus.label}: ${format(focus.value)}` : t.chart.hint}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          className="relative h-44 touch-pan-y rounded-md md:h-52"
        >
          {ticks.map((tick) => (
            <div
              key={tick}
              className={`absolute inset-x-0 h-px ${tick === 0 ? 'bg-line-strong' : 'bg-(--grid-line)'}`}
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end">
            {bars.map((bar, i) => (
              <div key={bar.key} className={`relative flex h-full min-w-0 flex-1 items-end justify-center ${active === i ? 'bg-(--chart-soft)' : ''}`}>
                <div
                  className={`w-[calc(100%-2px)] max-w-7 rounded-t-sm bg-(--chart) ${active !== null && active !== i ? 'opacity-55' : ''}`}
                  style={{ height: `${(bar.value / top) * 100}%`, minHeight: bar.value > 0 ? 2 : 0 }}
                />
              </div>
            ))}
          </div>
          {focus && active !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-max max-w-52 rounded-lg border border-line bg-raised px-3 py-1.5 text-sm shadow-float"
              style={{
                insetInlineStart: `${((active + 0.5) / bars.length) * 100}%`,
                transform: `translateX(${(lang === 'ar' ? 1 : -1) * ((active + 0.5) / bars.length) * 100}%)`,
              }}
            >
              <span className="block font-semibold tabular">{show(focus.value)}</span>
              <span className="text-ink-2">{focus.label}</span>
            </div>
          )}
        </div>
        <div />
        <div ref={axisRow} className="mt-1.5 flex h-5 text-xs text-muted" aria-hidden="true">
          {bars.map((bar, i) => (
            <span key={bar.key} className="relative min-w-0 flex-1">
              {shows(i) && (
                <span data-tick="" className={`absolute whitespace-nowrap ${centred ? 'start-1/2 -translate-x-1/2 rtl:translate-x-1/2' : 'start-0'}`}>{bar.tick}</span>
              )}
            </span>
          ))}
        </div>
      </div>
      <Numbers head={head} rows={bars.map((b) => [b.label, show(b.value)])} title={title} />
    </figure>
  )
}

export function Numbers({ title, head, rows }: { title: string; head: string[]; rows: [string, ...ReactNode[]][] }) {
  const { t } = useText()
  return (
    <details className="mt-2 text-sm">
      <summary className="touch-area inline-flex min-h-9 items-center rounded-lg text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
        {t.chart.table}
      </summary>
      <div className="mt-1 max-h-72 overflow-auto rounded-lg border border-line">
        <table className="w-full" aria-label={title}>
          <thead>
            <tr className="sticky top-0 bg-raised text-ink-2">
              {head.map((text) => (
                <th key={text} scope="col" className="px-3 py-1.5 text-start font-medium">
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]} className="border-t border-line">
                {row.map((cell, i) => (
                  <td key={head[i]} className="px-3 py-1.5 tabular">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
