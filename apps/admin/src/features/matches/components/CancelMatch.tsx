import { useState, type ReactNode } from 'react'
import { Money } from '../../../components/Money'
import { ReasonField } from '../../../components/ReasonField'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Checkbox } from '../../../components/ui/Field'
import { ActionError, Fact, Facts, Note, Skeleton } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { useQuery } from '../../../lib/useQuery'
import { ordersApi } from '../../orders/api'
import { matchesApi, type PanelMatch } from '../api'
import { matchTitle } from '../title'

/** Cancels a match only after showing how many orders it ends and how much money goes back. */
export function CancelMatch({
  match,
  onClose,
  onDone,
  onFailed,
}: {
  match: PanelMatch
  onClose: () => void
  onDone: (match: PanelMatch) => void
  onFailed: () => void
}) {
  const { t, of, number } = useText()
  const [reason, setReason] = useState('')
  const [understood, setUnderstood] = useState(false)
  const [checked, setChecked] = useState(false)
  const impact = useQuery(match.id, async (signal) => {
    const [orders, sales] = await Promise.all([
      ordersApi.search({ matchId: match.id, status: ['confirmed', 'pendingPayment'], pageSize: 1 }, signal),
      matchesApi.sales(match.id, signal),
    ])
    return { orders: orders.total, tickets: sales.sold, refundMinor: sales.revenueMinor }
  })
  const cancel = useAction(
    (_: void, requestId) => matchesApi.cancel(match.id, { reason: reason.trim(), version: match.version, requestId }),
    onFailed,
  )
  async function submit() {
    setChecked(true)
    if (!impact.data || !reason.trim() || !understood) return
    const result = await cancel.start()
    if (!result) return
    toast(t.matches.cancel.done)
    onDone(result)
  }
  const value = (text: ReactNode) => text ?? <Skeleton className="h-6 w-24" />
  return (
    <Dialog
      title={t.matches.cancel.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="danger" busy={cancel.busy} disabled={!impact.data}>
            {t.matches.cancel.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-lg font-semibold">{of(matchTitle(match))}</p>
        <Note tone="warn" icon="warning">
          <span className="font-semibold">{t.matches.cancel.warning}</span> {t.matches.cancel.text}
        </Note>
        {impact.error ? (
          <ActionError error={impact.error} />
        ) : (
          <Facts>
            <Fact term={t.matches.cancel.orders}>{value(impact.data && number(impact.data.orders))}</Fact>
            <Fact term={t.matches.cancel.tickets}>{value(impact.data && number(impact.data.tickets))}</Fact>
            <Fact term={t.matches.cancel.refund}>{value(impact.data && <Money minor={impact.data.refundMinor} />)}</Fact>
          </Facts>
        )}
        <ReasonField
          value={reason}
          onChange={setReason}
          suggestions={t.matches.cancel.reasons}
          error={checked && !reason.trim() ? t.form.reasonRequired : null}
        />
        <Checkbox
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          error={checked && !understood ? t.form.required : null}
        >
          {t.matches.cancel.confirm}
        </Checkbox>
        {cancel.error !== null && !cancel.busy && <ActionError error={cancel.error} />}
      </div>
    </Dialog>
  )
}
