import { TextArea, TextField } from '../../../components/ui/Field'
import type { Localized } from '../../../lib/contract'
import { useText } from '../../../lib/prefs'
import { columns } from './columns'

/** A text customers read in either language, so both are needed. */
export function BothLanguages({
  label,
  value,
  onChange,
  max,
  errorOf,
  lines,
}: {
  label: string
  value: Localized
  onChange: (value: Localized) => void
  max: number
  errorOf: (lang: keyof Localized) => string | null
  /** For a text of several lines. */
  lines?: number
}) {
  const { t, fill } = useText()
  const field = (lang: keyof Localized) => {
    const shared = {
      label: fill(lang === 'ar' ? t.pitches.inArabic : t.pitches.inEnglish, { label }),
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      lang,
      autoComplete: 'off',
      maxLength: max,
      value: value[lang],
      error: errorOf(lang),
    }
    const change = (text: string) => onChange({ ...value, [lang]: text })
    return lines ? (
      <TextArea {...shared} rows={lines} onChange={(e) => change(e.target.value)} />
    ) : (
      <TextField {...shared} onChange={(e) => change(e.target.value)} />
    )
  }
  return (
    <div className={columns}>
      {field('ar')}
      {field('en')}
    </div>
  )
}
