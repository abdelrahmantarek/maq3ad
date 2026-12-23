import { TextField } from '../../../components/ui/Field'
import { ActionError } from '../../../components/ui/States'
import { useText } from '../../../lib/prefs'
import { useSession } from '../session'
import type { usePasswordChange } from '../usePasswordChange'

export function PasswordFields({ form, currentLabel }: { form: ReturnType<typeof usePasswordChange>; currentLabel?: string }) {
  const { t } = useText()
  const { user } = useSession()
  return (
    <>
      <input type="email" autoComplete="username" value={user.email} readOnly hidden />
      <TextField
        label={currentLabel ?? t.auth.change.current}
        type="password"
        autoComplete="current-password"
        autoFocus
        dir="ltr"
        maxLength={128}
        value={form.current}
        onChange={(e) => form.typeCurrent(e.target.value)}
        error={form.wrong ? t.auth.change.wrong : form.missing ? t.form.required : null}
      />
      <TextField
        label={t.auth.change.next}
        type="password"
        autoComplete="new-password"
        dir="ltr"
        maxLength={128}
        value={form.next}
        onChange={(e) => form.typeNext(e.target.value)}
        hint={t.auth.change.hint}
        error={form.problem && t.errors[form.problem]}
      />
      {form.failure !== null && <ActionError error={form.failure} />}
    </>
  )
}
