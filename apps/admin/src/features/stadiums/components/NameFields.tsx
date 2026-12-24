import { TextField } from '../../../components/ui/Field'
import type { Names } from '../names'
import { useStadiumText } from '../useStadiumText'

/** The name and the city in both languages, as customers will read them. */
export function NameFields({ value, onChange, checked }: { value: Names; onChange: (value: Names) => void; checked: boolean }) {
  const { t, s } = useStadiumText()
  const field = (key: keyof Names, lang: 'ar' | 'en', label: string) => (
    <TextField
      label={label}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      lang={lang}
      maxLength={80}
      autoComplete="off"
      value={value[key][lang]}
      onChange={(e) => onChange({ ...value, [key]: { ...value[key], [lang]: e.target.value } })}
      error={checked && !value[key][lang].trim() ? t.form.required : null}
    />
  )
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field('name', 'ar', s.details.nameAr)}
      {field('name', 'en', s.details.nameEn)}
      {field('city', 'ar', s.details.cityAr)}
      {field('city', 'en', s.details.cityEn)}
    </div>
  )
}
