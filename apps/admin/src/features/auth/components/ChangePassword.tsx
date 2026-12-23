import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { useText } from '../../../lib/prefs'
import { usePasswordChange } from '../usePasswordChange'
import { PasswordFields } from './PasswordFields'

export function ChangePassword({ onClose }: { onClose: () => void }) {
  const { t } = useText()
  const form = usePasswordChange(() => {
    toast(t.auth.change.done)
    onClose()
  })
  return (
    <Dialog
      title={t.auth.change.title}
      onClose={onClose}
      onSubmit={() => void form.submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {t.auth.change.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <PasswordFields form={form} />
        <Note tone="plain" icon="shield">
          {t.auth.change.note}
        </Note>
      </div>
    </Dialog>
  )
}
