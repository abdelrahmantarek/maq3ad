import { useId, useState } from 'react'
import { describe } from '../../../components/ui/fieldParts'
import { IconButton } from '../../../components/ui/Button'
import { Frame } from '../../../components/ui/Field'
import { latinDigits } from '../../../lib/format'
import { useStadiumText } from '../useStadiumText'

/**
 * A whole number between two limits, typed or stepped. Only a number that is allowed is passed
 * on; anything else stays in the field with the reason until the field is left.
 */
export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  const { s, fill, number } = useStadiumText()
  const id = useId()
  const [typed, setTyped] = useState<string | null>(null)
  const read = (text: string) => (/^\d{1,3}$/.test(latinDigits(text).trim()) ? Number(latinDigits(text)) : NaN)
  const allowed = (n: number) => n >= min && n <= max
  const error = typed !== null && !allowed(read(typed)) ? fill(s.builder.size.between, { min: number(min), max: number(max) }) : null
  const go = (by: number) => {
    setTyped(null)
    // From a measure between two whole numbers a step goes to the next whole one.
    onChange(Math.min(max, Math.max(min, (by > 0 ? Math.floor(value) : Math.ceil(value)) + by)))
  }
  return (
    <Frame id={id} label={label} error={error}>
      <div className="flex rounded-lg border border-line-strong/70 bg-surface has-[[aria-invalid=true]]:border-bad">
        <IconButton icon="minus" label={fill(s.builder.size.less, { label })} disabled={value <= min} onClick={() => go(-step)} />
        <input
          id={id}
          role="spinbutton"
          inputMode="numeric"
          autoComplete="off"
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-invalid={error ? true : undefined}
          aria-describedby={describe(id, null, error)}
          value={typed ?? number(value)}
          onChange={(e) => {
            setTyped(e.target.value)
            const next = read(e.target.value)
            if (allowed(next)) onChange(next)
          }}
          onBlur={() => setTyped(null)}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0
            if (by === 0) return
            e.preventDefault()
            go(by)
          }}
          className="tabular min-h-11 w-full min-w-0 bg-transparent text-center font-medium text-ink"
        />
        <IconButton icon="plus" label={fill(s.builder.size.more, { label })} disabled={value >= max} onClick={() => go(step)} />
      </div>
    </Frame>
  )
}
