import { useState } from 'react'
import { ReasonField } from '../../../components/ReasonField'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { TextField } from '../../../components/ui/Field'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { customersApi } from '../api'

export function EraseCustomer({ id, name, onClose, onDone }: { id: string; name: string; onClose: () => void; onDone: () => void }) {
  const { t, fill } = useText()
  const e = t.customers.erase
  const [reason, setReason] = useState('')
  const [word, setWord] = useState('')
  const [checked, setChecked] = useState(false)
  const matches = word.trim().toLowerCase() === e.word.toLowerCase()
  const erase = useAction(async () => {
    await customersApi.erase(id, reason.trim())
    return true
  })
  async function submit() {
    setChecked(true)
    if (!reason.trim() || !matches) return
    if (!(await erase.start())) return
    toast(e.done)
    onDone()
  }
  return (
    <Dialog
      title={e.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="danger" busy={erase.busy}>
            {e.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-lg font-semibold" dir="auto">
          {name}
        </p>
        <Note tone="warn" icon="warning">
          {e.text}
        </Note>
        <ReasonField
          label={e.reason}
          value={reason}
          onChange={setReason}
          suggestions={e.reasons}
          hint={e.reasonHint}
          error={checked && !reason.trim() ? t.form.reasonRequired : null}
        />
        <TextField
          label={fill(e.confirmLabel, { word: e.word })}
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          value={word}
          onChange={(event) => setWord(event.target.value)}
          error={checked && !matches ? e.mismatch : null}
        />
        {erase.error !== null && !erase.busy && <ActionError error={erase.error} />}
      </div>
    </Dialog>
  )
}
