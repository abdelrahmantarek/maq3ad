import { useState } from 'react'
import { ReasonField } from '../../../components/ReasonField'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { SelectField } from '../../../components/ui/Field'
import { ActionError } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { useText } from '../../../lib/prefs'
import { isoSeconds, MINUTE } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { calendarApi } from '../api'
import type { BoardColumn } from '../model'

/** Takes hours of one day off sale. */
export function BlockDialog({
  column,
  at,
  zone,
  onClose,
  onDone,
  onRejected,
}: {
  column: BoardColumn
  at: number
  zone: string
  onClose: () => void
  onDone: () => void
  onRejected: () => void
}) {
  const { t, of, fill, join, day, instant } = useText()
  const length = column.resource.slotMinutes * MINUTE
  const [from, setFrom] = useState(at)
  const [to, setTo] = useState(at + length)
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const starts = column.slots.filter((s) => s.state !== 'past').map((s) => s.at)
  const ends = starts.map((s) => s + length).filter((end) => end > from)
  const until = ends.includes(to) ? to : from + length
  const block = useAction(
    (_: void, requestId) =>
      calendarApi.createBlock({
        pitchId: column.resource.pitchId,
        startsAt: isoSeconds(from),
        endsAt: isoSeconds(until),
        reason: reason.trim(),
        requestId,
      }),
    onRejected,
  )
  const codes = isApiError(block.error, 'slot_unavailable') ? (block.error.params.bookings as string[] | undefined) : undefined

  async function submit() {
    setChecked(true)
    if (!reason.trim()) return
    if (!(await block.start())) return
    toast(t.calendar.block.done)
    onDone()
  }

  return (
    <Dialog
      title={t.calendar.block.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={block.busy}>
            {t.calendar.block.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div>
          <p className="font-semibold">
            {join(of(column.resource.name), day(column.date, 'dateMedium'))}
          </p>
          <p className="mt-1 text-ink-2">{t.calendar.block.intro}</p>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-4">
          <SelectField label={t.calendar.block.from} value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {starts.map((s) => (
              <option key={s} value={s}>
                {instant(s, zone, 'time')}
              </option>
            ))}
          </SelectField>
          <SelectField label={t.calendar.block.to} value={until} onChange={(e) => setTo(Number(e.target.value))}>
            {ends.map((s) => (
              <option key={s} value={s}>
                {instant(s, zone, 'time')}
              </option>
            ))}
          </SelectField>
        </div>
        <ReasonField
          label={t.calendar.block.reason}
          hint={t.calendar.block.reasonHint}
          value={reason}
          onChange={setReason}
          suggestions={t.calendar.block.reasons}
          error={checked && !reason.trim() ? t.form.reasonRequired : null}
        />
        {block.error !== null && !block.busy && (
          <ActionError
            error={block.error}
            text={codes && codes.length > 0 ? fill(t.calendar.block.conflict, { codes: join(...codes) }) : undefined}
          />
        )}
      </div>
    </Dialog>
  )
}
