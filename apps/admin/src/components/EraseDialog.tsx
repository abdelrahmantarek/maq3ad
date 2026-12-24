import { useState } from 'react'
import { useText } from '../lib/prefs'
import { useAction } from '../lib/useAction'
import { ReasonField } from './ReasonField'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { TextField } from './ui/Field'
import { ActionError, Note } from './ui/States'
import { toast } from './ui/toast'

/** The server takes no shorter reason. */
const REASON_MIN = 3

/** Erases somebody's personal data for good, after a reason for the audit log and a typed word. */
export function EraseDialog<Result>({
  texts,
  name,
  erase,
  onClose,
  onDone,
  onFailed,
}: {
  texts: { title: string; text: string; reasons: string[]; done: string }
  name: string
  erase: (reason: string) => Promise<Result>
  onClose: () => void
  onDone: (result: Result) => void
  onFailed?: () => void
}) {
  const { t, fill } = useText()
  const [reason, setReason] = useState('')
  const [word, setWord] = useState('')
  const [checked, setChecked] = useState(false)
  const given = reason.trim().length >= REASON_MIN
  const matches = word.trim().toLowerCase() === t.erase.word.toLowerCase()
  const run = useAction(async () => ({ result: await erase(reason.trim()) }), onFailed)
  async function submit() {
    setChecked(true)
    if (!given || !matches) return
    const answer = await run.start()
    if (!answer) return
    toast(texts.done)
    onDone(answer.result)
  }
  return (
    <Dialog
      title={texts.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="danger" busy={run.busy}>
            {t.erase.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-lg font-semibold" dir="auto">
          {name}
        </p>
        <Note tone="warn" icon="warning">
          {texts.text}
        </Note>
        <ReasonField
          label={t.erase.reason}
          value={reason}
          onChange={setReason}
          suggestions={texts.reasons}
          hint={t.erase.reasonHint}
          error={checked && !given ? t.form.reasonRequired : null}
        />
        <TextField
          label={fill(t.erase.confirmLabel, { word: t.erase.word })}
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          value={word}
          onChange={(event) => setWord(event.target.value)}
          error={checked && !matches ? t.erase.mismatch : null}
        />
        {run.error !== null && !run.busy && <ActionError error={run.error} />}
      </div>
    </Dialog>
  )
}
