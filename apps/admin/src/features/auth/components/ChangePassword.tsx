import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { TextField } from '../../../components/ui/Field'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { authApi } from '../api'
import { isStrong } from '../password'
import { useSession } from '../session'

/** New staff start with a password someone else has seen; this is where they replace it. */
export function ChangePassword({ onClose }: { onClose: () => void }) {
  const { t } = useText()
  const { user } = useSession()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [checked, setChecked] = useState(false)
  const change = useAction(async () => {
    await authApi.changePassword(current, next)
    return true
  })
  const wrong = isApiError(change.error, 'invalid_credentials')
  async function submit() {
    setChecked(true)
    if (!current || !isStrong(next)) return
    if (!(await change.start())) return
    toast(t.auth.change.done)
    onClose()
  }
  return (
    <Dialog
      title={t.auth.change.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={change.busy}>
            {t.auth.change.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <input type="email" autoComplete="username" value={user.email} readOnly hidden />
        <TextField
          label={t.auth.change.current}
          type="password"
          autoComplete="current-password"
          dir="ltr"
          maxLength={128}
          value={current}
          onChange={(e) => {
            setCurrent(e.target.value)
            if (wrong) change.reset()
          }}
          error={wrong ? t.auth.change.wrong : checked && !current ? t.form.required : null}
        />
        <TextField
          label={t.auth.change.next}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          maxLength={128}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          hint={t.auth.change.hint}
          error={checked && !isStrong(next) ? t.errors.weak_password : null}
        />
        <Note tone="plain" icon="shield">
          {t.auth.change.note}
        </Note>
        {change.error !== null && !change.busy && !wrong && <ActionError error={change.error} />}
      </div>
    </Dialog>
  )
}
