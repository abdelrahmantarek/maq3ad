import { PasswordField } from '../../../components/ui/Input'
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
      <PasswordField
        label={currentLabel ?? t.auth.change.current}
        autoComplete="current-password"
        autoFocus
        maxLength={128}
        value={form.current}
        onChange={(e) => form.typeCurrent(e.target.value)}
        error={form.wrong ? t.auth.change.wrong : form.missing ? t.form.required : null}
      />
      <PasswordField
        label={t.auth.change.next}
        autoComplete="new-password"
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
