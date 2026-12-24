import { isApiError } from '../lib/api'
import { useText } from '../lib/prefs'
import { TextField } from './ui/Field'
import type { useContact } from './useContact'

/** The two fields of somebody booked for, with what the form or the server has against them. */
export function ContactFields({
  contact,
  checked,
  error,
  path = '',
  phoneHint,
}: {
  contact: ReturnType<typeof useContact>
  checked: boolean
  error: unknown
  /** Where the server finds them in the request, such as `customer.`. */
  path?: string
  phoneHint?: string
}) {
  const { t } = useText()
  const refused = (field: string) => isApiError(error) && error.fieldErrors.some((e) => e.field === path + field)
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label={t.contact.name}
        autoComplete="off"
        maxLength={80}
        disabled={contact.demo}
        value={contact.name}
        onChange={(e) => contact.setName(e.target.value)}
        error={(checked && !contact.name.trim()) || refused('name') ? t.form.required : null}
      />
      <TextField
        label={t.contact.phone}
        hint={phoneHint}
        type="tel"
        dir="ltr"
        inputClassName="text-start"
        autoComplete="off"
        maxLength={24}
        disabled={contact.demo}
        value={contact.phone}
        onChange={(e) => contact.setPhone(e.target.value)}
        error={(checked && !contact.e164) || refused('phone') ? t.form.invalidPhone : null}
      />
    </div>
  )
}
