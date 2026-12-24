"use client";

import { useWhileOpen } from "@/components/motion/use-motion";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Dialog } from "@/components/ui/dialog";
import { sectionTitle } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { toast } from "@/components/ui/toast";
import { zoneName } from "@/i18n/zones";
import { useLocale, useMessages } from "@/lib/messages";
import { ticketsApi, type TicketOrder } from "../api";
import { ticketErrorText } from "../domain/errors";
import { useSingleRequest } from "../use-single-request";

/** Whether the booking can be cancelled, until when and for how much; and the way to do it. */
export function CancelRules({ order, onCancel }: { order: TicketOrder; onCancel: () => void }) {
  const t = useMessages("tickets").order.cancel;
  const locale = useLocale();
  const { timeZone } = order.match.stadium;
  const used = order.tickets.some((ticket) => ticket.status === "used");
  const late = Date.parse(order.cancelDeadlineAt) <= Date.parse(order.serverTime);
  const text = order.canCancel ? (late ? t.openAfterChange : t.open) : used ? t.used : t.closed;
  return (
    <section className="grid gap-2 md:gap-3">
      <h2 className={sectionTitle}>{t.title}</h2>
      <p className="text-sm text-muted">
        <RichText
          text={text}
          values={{
            total: (
              <Price
                minor={order.refundableMinor}
                currency={order.pricing.currency}
                locale={locale}
                className="font-bold text-text"
              />
            ),
            deadline: (
              <DateTime
                iso={order.cancelDeadlineAt}
                timeZone={timeZone}
                locale={locale}
                format="dateTimeLong"
                className="font-bold text-text"
              />
            ),
            zone: zoneName(timeZone, locale),
          }}
        />
      </p>
      {order.canCancel ? (
        <Button variant="ghost" size="sm" className="-ms-3.5 justify-self-start text-danger! hover:bg-danger-soft md:-ms-4" onClick={onCancel}>
          {t.button}
        </Button>
      ) : null}
    </section>
  );
}

/** One question, with the amount that comes back; no reason is asked for. */
export function CancelDialog({
  order: latest,
  open,
  onClose,
  onDone,
  onOutdated,
}: {
  order: TicketOrder;
  open: boolean;
  onClose: () => void;
  onDone: (order: TicketOrder) => void;
  /** The server knows better than the page whether this can be cancelled. */
  onOutdated: () => void;
}) {
  const order = useWhileOpen(open, latest);
  const messages = useMessages("tickets");
  const t = messages.order.cancel;
  const errors = useMessages("common").errors;
  const locale = useLocale();
  const { busy, send } = useSingleRequest();
  const paid = order.payment?.status === "succeeded";

  async function cancel() {
    try {
      const next = await send((requestId) => ticketsApi.cancelOrder(order.id, { requestId }));
      if (!next) return;
      onDone(next);
      onClose();
      toast({ message: paid ? t.done : t.doneUnpaid, tone: "success" });
    } catch (error) {
      toast({ message: ticketErrorText(error, messages.errors, errors), tone: "danger" });
      onOutdated();
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.confirmTitle}
      description={paid ? t.confirmText : t.confirmUnpaid}
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="danger" busy={busy} onClick={cancel}>
            {t.confirm}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t.keep}
          </Button>
        </>
      }
    >
      {paid ? (
        <p className="flex items-baseline justify-between gap-4 rounded-card border border-line-soft bg-surface-2 px-4 py-3">
          <span className="text-sm">{t.refund}</span>
          <Price
            minor={order.refundableMinor}
            currency={order.pricing.currency}
            locale={locale}
            className="text-xl font-bold"
          />
        </p>
      ) : null}
    </Dialog>
  );
}
