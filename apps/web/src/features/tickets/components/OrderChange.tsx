"use client";

import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Notice } from "@/components/ui/notice";
import { RichText } from "@/components/ui/rich-text";
import { toast } from "@/components/ui/toast";
import { zoneName } from "@/i18n/zones";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { ticketsApi, type TicketOrder } from "../api";
import { ticketErrorText } from "../domain/errors";
import { useSingleRequest } from "../use-single-request";

/** What the organisers changed, why, and the visitor's two answers when one is needed. */
export function OrderChange({
  order,
  onDone,
  onCancel,
  onOutdated,
}: {
  order: TicketOrder;
  onDone: (order: TicketOrder) => void;
  onCancel: () => void;
  onOutdated: () => void;
}) {
  const messages = useMessages("tickets");
  const t = messages.order.change;
  const errors = useMessages("common").errors;
  const locale = useLocale();
  const { busy, send } = useSingleRequest();
  const change = order.changeNotice;
  if (!change) return null;

  const { timeZone } = order.match.stadium;
  const title = {
    moved: t.moved,
    cancelledByStaff: t.cancelledByStaff,
    matchRescheduled: t.rescheduled,
    matchCancelled: t.cancelledMatch,
  }[change.kind];

  async function accept() {
    try {
      const next = await send((requestId) => ticketsApi.acceptChange(order.id, { requestId, version: order.version }));
      if (!next) return;
      onDone(next);
      toast({ message: t.accepted, tone: "success" });
    } catch (error) {
      toast({ message: ticketErrorText(error, messages.errors, errors), tone: "danger" });
      onOutdated();
    }
  }

  return (
    <Notice
      tone={change.needsAnswer ? "warn" : "info"}
      title={title}
      live={change.needsAnswer}
      action={
        change.needsAnswer ? (
          <>
            <Button size="sm" busy={busy} onClick={accept}>
              {t.accept}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={onCancel}>
              {t.cancel}
            </Button>
          </>
        ) : null
      }
    >
      <div className="grid gap-1">
        {change.previousStartsAt ? (
          <p>
            <RichText
              text={t.rescheduledText}
              values={{
                before: (
                  <DateTime iso={change.previousStartsAt} timeZone={timeZone} locale={locale} format="dateTimeLong" />
                ),
                after: (
                  <DateTime
                    iso={order.match.kickoffAt}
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
        ) : null}
        {change.kind === "matchCancelled" ? <p>{t.cancelledMatchText}</p> : null}
        {change.reason ? <p>{fill(t.reason, { reason: change.reason })}</p> : null}
        {change.needsAnswer ? <p>{t.choose}</p> : null}
      </div>
    </Notice>
  );
}
