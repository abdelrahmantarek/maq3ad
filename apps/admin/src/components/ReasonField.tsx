import { useText } from '../lib/prefs'
import { TextArea } from './ui/Field'

/** Common reasons are one press away; anything else can be typed. */
export function ReasonField({
  value,
  onChange,
  suggestions,
  hint,
  error,
  label,
}: {
  value: string
  onChange: (value: string) => void
  suggestions: string[]
  hint?: string
  error?: string | null
  label?: string
}) {
  const { t } = useText()
  return (
    <div className="grid gap-2">
      <TextArea
        label={label ?? t.form.reason}
        hint={hint ?? t.form.reasonHint}
        error={error}
        value={value}
        maxLength={200}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {suggestions.map((text) => (
          <button
            key={text}
            type="button"
            aria-pressed={value === text}
            onClick={() => onChange(text)}
            className={`touch-area min-h-9 rounded-lg border px-3 text-sm ${
              value === text ? 'border-accent bg-accent-soft text-accent-text' : 'border-line text-ink-2 hover:bg-raised'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
