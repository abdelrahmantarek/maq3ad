"use client";

import { EntryCode } from "@/components/booking/entry-code";
import { ShareButton } from "@/components/booking/share-button";
import { StatusPill, type Tone } from "@/components/ui/badge";
import { TicketCut } from "@/components/ui/ticket";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { ticketsApi, type Ticket, type TicketOrder } from "../api";
import { blockText, seatText } from "../domain/seats";
import { ticketContent, useShareTexts } from "../share";

const tones: Record<Ticket["status"], Tone> = { valid: "success", used: "neutral", cancelled: "danger" };

/** One seat's ticket: where to sit on one side, the code to show at the gate on the other. */
export function TicketCard({ ticket, match }: { ticket: Ticket; match: TicketOrder["match"] }) {
  const messages = useMessages("tickets");
  const texts = useShareTexts();
  const t = messages.order;
  const locale = useLocale();
  const { seat, status } = ticket;
  const name = seatText(messages.seatLine, seat, locale);

  return (
    <article
      aria-label={name}
      className="flex h-full flex-col rounded-card border border-line bg-surface shadow-raised md:flex-row"
    >
      <div className="grid gap-2.5 p-3 md:flex-1 md:gap-5 md:content-between md:p-6">
        <div className="flex items-center justify-between gap-3 md:items-start">
          {/* One line on a phone: the code below it is what the ticket is for. */}
          <dl className="flex flex-wrap gap-x-4 md:gap-10">
            {[
              [t.block, blockText(seat.block, locale)],
              [t.row, formatNumber(seat.row, locale)],
              [t.seat, formatNumber(seat.number, locale)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline gap-1 md:block">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-lg font-bold md:text-2xl">{value}</dd>
              </div>
            ))}
          </dl>
          <StatusPill tone={tones[status]}>{t.ticketStatus[status]}</StatusPill>
        </div>
        {status === "cancelled" ? (
          <p className="text-sm">
            <span className="text-muted">{t.ticketCode}</span>{" "}
            <bdi dir="ltr" className="font-bold tracking-wide whitespace-nowrap">
              {ticket.code}
            </bdi>
          </p>
        ) : (
          <p className="text-sm text-muted max-md:hidden">{t.showAtGate}</p>
        )}
      </div>
      {status === "cancelled" ? null : (
        <>
          <TicketCut from="md" />
          <div className="p-3 pt-2.5 md:p-6">
            <EntryCode
              id={ticket.id}
              load={ticketsApi.qrSrc}
              code={ticket.code}
              codeLabel={t.ticketCode}
              alt={fill(t.qr, { code: ticket.code })}
              enlarge={fill(t.enlarge, { seat: name })}
              title={name}
              hint={t.showAtGate}
            >
              {status === "valid" ? (
                <>
                  <ShareButton variant="secondary" content={ticketContent(match, ticket, texts, locale)}>
                    {t.send}
                  </ShareButton>
                  <p className="text-sm text-muted">{t.sendHint}</p>
                </>
              ) : null}
            </EntryCode>
          </div>
        </>
      )}
    </article>
  );
}
