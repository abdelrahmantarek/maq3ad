import type { ReactNode } from 'react'
import { useText } from '../lib/prefs'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { ActionError } from './ui/States'

export function ConfirmDialog({
  title,
  text,
  submit,
  danger,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  title: string
  text: ReactNode
  submit: string
  danger?: boolean
  busy: boolean
  error: unknown
  onSubmit: () => void
  onClose: () => void
}) {
  const { t } = useText()
  return (
    <Dialog
      title={title}
      onClose={onClose}
      onSubmit={onSubmit}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>
            {submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 pb-1">
        <p>{text}</p>
        {error !== null && !busy && <ActionError error={error} />}
      </div>
    </Dialog>
  )
}
