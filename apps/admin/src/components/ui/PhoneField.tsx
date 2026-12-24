import { PhoneControl } from '@maq3ad/controls/phone-field'
import { useId } from 'react'
import { HOME_COUNTRY } from '../../lib/phone'
import { useText } from '../../lib/prefs'
import { Frame } from './Field'
import { box, describe, useListLabels, type FieldProps } from './fieldParts'

/** A phone number with the flag and calling code of its country. Its value is one text; see `lib/phone`. */
export function PhoneField({
  label, hint, error, optional, className, value, onChange, disabled,
}: FieldProps & { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const id = useId()
  const { t, lang } = useText()
  const labels = useListLabels()
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <PhoneControl
        id={id}
        value={value}
        onChange={onChange}
        disabled={disabled}
        locale={lang}
        defaultCountry={HOME_COUNTRY}
        // The number of a customer: what the browser remembers is somebody else's.
        autoComplete="off"
        labels={{ ...labels, search: t.phone.search, country: t.phone.country, countryHint: t.phone.countryHint }}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, hint, error)}
        countryClassName={`${box} rounded-l-lg border-r-0 ps-3 pe-2 ${error ? 'border-bad' : 'border-line-strong/70'}`}
        className={`${box} rounded-r-lg border-line-strong/70 px-3 tabular`}
      />
    </Frame>
  )
}
