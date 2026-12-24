import { useState } from 'react'
import { CorrectContact } from '../../../components/CorrectContact'
import { CustomerLink } from '../../../components/CustomerLink'
import { Filled } from '../../../components/Filled'
import { History } from '../../../components/History'
import { Money } from '../../../components/Money'
import { ReasonField } from '../../../components/ReasonField'
import { RevealPhone } from '../../../components/RevealPhone'
import { Button } from '../../../components/ui/Button'
import { Dialog, SidePanel } from '../../../components/ui/Dialog'
import { Checkbox } from '../../../components/ui/Field'
import { ActionError, Badge, Fact, Facts, LoadError, Note, SkeletonRows } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { paymentText } from '../../../lib/paymentText'
import { useText } from '../../../lib/prefs'
import { DEFAULT_ZONE } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { useWide } from '../../../lib/useMedia'
import { useQuery } from '../../../lib/useQuery'
import { ordersApi, type PanelTicketOrderDetail } from '../api'
import { orderTone } from '../look'

export function OrderPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { t, of, fill, join, instant, number, count, digits } = useText()
  const wide = useWide()
  const [ask, setAsk] = useState<'cancel' | 'correct' | null>(null)
  const query = useQuery(id, (signal) => ordersApi.get(id, signal))
  const order = query.data
  const zone = DEFAULT_ZONE
  const changed = (next: PanelTicketOrderDetail) => {
    query.setData(next)
    setAsk(null)
    onChanged()
  }
  /** After a refusal the details on screen may be old. */
  const refused = () => {
    query.reload()
    onChanged()
  }
  return (
    <>
      <SidePanel
        title={t.orders.panel.title}
        modal={!wide}
        onClose={onClose}
        footer={
          order &&
          (order.status === 'confirmed' || order.status === 'pendingPayment') && (
            <Button variant="dangerQuiet" icon="close" className="w-full" onClick={() => setAsk('cancel')}>
              {t.orders.cancel.action}
            </Button>
          )
        }
      >
        {!order && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
        {!order && query.error === null && <SkeletonRows rows={6} />}
        {order && (
          <div className="grid gap-6">
            <div className="grid justify-items-start gap-2">
              <Badge tone={orderTone[order.status]}>{t.orders.statuses[order.status]}</Badge>
              <p className="text-xl font-semibold">
                <bdi>{order.customer?.name ?? t.customer.anonymous}</bdi>
              </p>
              <p>
                {of(order.match.title)}
                <br />
                <span className="text-ink-2">{instant(order.match.kickoffAt, zone, 'dateTimeFull')}</span>
              </p>
            </div>
            <Facts>
              <Fact term={t.orders.columns.code}>
                <span className="code">{order.code}</span>
              </Fact>
              {order.customer && (
                <Fact term={t.customer.phone}>
                  <RevealPhone key={order.version} masked={order.customer.phoneMasked} reveal={() => ordersApi.revealPhone(id)} />
                </Fact>
              )}
              <Fact term={t.orders.columns.seats}>{count(order.seats, t.orders.seats)}</Fact>
              <Fact term={t.money.total}>
                <Money minor={order.pricing.totalMinor} />
                <span className="block text-sm font-normal text-ink-2">
                  <Filled text={t.money.withFee} values={{ fee: <Money minor={order.pricing.feesMinor} /> }} />
                </span>
              </Fact>
              <Fact term={t.bookings.columns.payment}>{paymentText(order.payment, { t, join })}</Fact>
              <Fact term={t.orders.columns.created}>{instant(order.createdAt, zone, 'dateTimeFull')}</Fact>
            </Facts>
            {order.customer && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <Button onClick={() => setAsk('correct')}>{t.contact.correct}</Button>
                <CustomerLink id={order.customer.id} />
              </div>
            )}
            {order.tickets.length > 0 && (
              <section>
                <h3 className="mb-2 font-semibold">{t.orders.panel.tickets}</h3>
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {order.tickets.map((ticket) => (
                    <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2.5">
                      <span>
                        <span className="block font-medium">
                          {fill(t.orders.panel.seat, {
                            block: digits(ticket.seat.block),
                            row: number(ticket.seat.row),
                            number: number(ticket.seat.number),
                          })}
                        </span>
                        <span className="code text-sm text-ink-2">{ticket.code}</span>
                      </span>
                      <span className="text-end">
                        <Badge tone={ticket.status === 'valid' ? 'good' : ticket.status === 'used' ? 'info' : 'bad'}>
                          {t.orders.ticketStatus[ticket.status]}
                        </Badge>
                        {ticket.usedAt && (
                          <span className="block text-sm text-ink-2">
                            {fill(t.orders.panel.used, { time: instant(ticket.usedAt, zone, 'time') })}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <History entries={order.history} zone={zone} name={(entry) => t.orders.statuses[entry.to]} />
          </div>
        )}
      </SidePanel>
      {order && ask === 'cancel' && <CancelOrder order={order} onClose={() => setAsk(null)} onFailed={refused} onDone={changed} />}
      {order && ask === 'correct' && (
        <CorrectContact
          customer={order.customer}
          code={order.code}
          reveal={() => ordersApi.revealPhone(id)}
          save={(contact) => ordersApi.correctContact(id, { ...contact, version: order.version })}
          onClose={() => setAsk(null)}
          onDone={changed}
          onFailed={refused}
        />
      )}
    </>
  )
}

function CancelOrder({
  order,
  onClose,
  onDone,
  onFailed,
}: {
  order: PanelTicketOrderDetail
  onClose: () => void
  onDone: (order: PanelTicketOrderDetail) => void
  onFailed: () => void
}) {
  const { t, fill, count } = useText()
  const [reason, setReason] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [checked, setChecked] = useState(false)
  // A ticket may also be used while this dialog is open: the server then refuses, and `order` is read again.
  const used = order.usedTickets > 0
  const cancel = useAction(
    (_: void, requestId) =>
      ordersApi.cancel(order.id, {
        reason: reason.trim(),
        version: order.version,
        requestId,
        ...(used && { acknowledgeUsed: acknowledged }),
      }),
    onFailed,
  )
  const confirmed = order.status === 'confirmed'
  async function submit() {
    setChecked(true)
    if (!reason.trim() || (used && !acknowledged)) return
    const result = await cancel.start()
    if (!result) return
    toast(fill(t.orders.cancel.done, { code: result.code }))
    onDone(result)
  }
  return (
    <Dialog
      title={t.orders.cancel.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="danger" busy={cancel.busy} disabled={used && !acknowledged}>
            {t.orders.cancel.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p>
          <bdi className="font-semibold">{order.customer?.name ?? t.customer.anonymous}</bdi> <span className="code text-ink-2">{order.code}</span>
        </p>
        {used && (
          <Note tone="warn" icon="warning">
            {count(order.usedTickets, t.orders.cancel.used)}
          </Note>
        )}
        <Note tone={confirmed && !used ? 'warn' : 'plain'} icon="ticket">
          {confirmed ? (
            <Filled text={t.orders.cancel.whole} values={{ amount: <Money minor={order.pricing.totalMinor} /> }} />
          ) : (
            t.orders.cancel.unconfirmed
          )}
        </Note>
        <ReasonField
          value={reason}
          onChange={setReason}
          suggestions={t.orders.cancel.reasons}
          error={checked && !reason.trim() ? t.form.reasonRequired : null}
        />
        {used && (
          <Checkbox checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)}>
            {t.orders.cancel.acknowledge}
          </Checkbox>
        )}
        {cancel.error !== null && !cancel.busy && <ActionError error={cancel.error} />}
      </div>
    </Dialog>
  )
}
