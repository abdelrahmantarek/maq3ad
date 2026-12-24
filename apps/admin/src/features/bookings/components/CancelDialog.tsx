import { useState } from 'react'
import { Filled } from '../../../components/Filled'
import { Money } from '../../../components/Money'
import { ReasonField } from '../../../components/ReasonField'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { bookingsApi, type PanelBooking } from '../api'
import { bookedBy } from '../look'

export function CancelDialog({
  booking,
  onClose,
  onDone,
  onFailed,
}: {
  booking: PanelBooking
  onClose: () => void
  onDone: (booking: PanelBooking) => void
  onFailed: () => void
}) {
  const { t, fill } = useText()
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const cancel = useAction((_: void, requestId) =>
    bookingsApi.cancel(booking.id, { reason: reason.trim(), version: booking.version, requestId }),
  )
  const amount = <Money minor={booking.refundableMinor} />
  const refund = booking.refundableMinor > 0

  async function submit() {
    setChecked(true)
    if (!reason.trim()) return
    const result = await cancel.start()
    if (!result) return onFailed()
    toast(fill(t.bookings.cancel.done, { code: result.code }))
    onDone(result)
  }

  return (
    <Dialog
      title={t.bookings.cancel.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="danger" busy={cancel.busy}>
            {refund ? <Filled text={t.bookings.cancel.submit} values={{ amount }} /> : t.bookings.cancel.submitFree}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p>
          <bdi className="font-semibold">{bookedBy(booking, t)}</bdi> <span className="code text-ink-2">{booking.code}</span>
        </p>
        <Note tone={refund ? 'warn' : 'plain'} icon="coin">
          {refund ? <Filled text={t.bookings.cancel.refund} values={{ amount }} /> : t.bookings.cancel.noRefund}
        </Note>
        <ReasonField
          value={reason}
          onChange={setReason}
          suggestions={t.bookings.cancel.reasons}
          hint={booking.customer?.id ? undefined : t.form.reasonStaffOnly}
          error={checked && !reason.trim() ? t.form.reasonRequired : null}
        />
        {cancel.error !== null && !cancel.busy && <ActionError error={cancel.error} />}
      </div>
    </Dialog>
  )
}
