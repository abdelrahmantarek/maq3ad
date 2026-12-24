"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { StatusPill, type Tone } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { RefreshIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { TicketCut } from "@/components/ui/ticket";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { ticketsApi, type Ticket } from "../api";
import { blockText, seatText } from "../domain/seats";

const tones: Record<Ticket["status"], Tone> = { valid: "success", used: "neutral", cancelled: "danger" };

/** One seat's ticket: where to sit on one side, the code to show at the gate on the other. */
export function TicketCard({ ticket }: { ticket: Ticket }) {
  const messages = useMessages("tickets");
  const t = messages.order;
  const locale = useLocale();
  const [open, setOpen] = useState(false);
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
          <div className="grid justify-items-center gap-1 p-3 pt-2.5 text-center md:gap-2 md:p-6">
            <button
              type="button"
              className="rounded-card border border-line bg-white p-2 shadow-raised press md:p-2.5"
              aria-label={fill(t.enlarge, { seat: name })}
              onClick={() => setOpen(true)}
            >
              <TicketCode ticket={ticket} className="size-36 md:size-40" />
            </button>
            <p>
              <span className="sr-only">{t.ticketCode}</span>{" "}
              <bdi dir="ltr" className="text-2xl font-bold tracking-widest text-green md:text-xl">
                {ticket.code}
              </bdi>
            </p>
            <p className="text-xs text-muted md:hidden">{t.showAtGate}</p>
            <Dialog open={open} onClose={() => setOpen(false)} title={name} size="sm">
              <div className="grid justify-items-center gap-3 pb-2 text-center">
                <TicketCode ticket={ticket} className="size-[min(18rem,70vw)]" />
                <bdi dir="ltr" className="text-2xl font-bold tracking-widest text-green">
                  {ticket.code}
                </bdi>
                <p className="text-sm text-muted">{t.showAtGate}</p>
              </div>
            </Dialog>
          </div>
        </>
      )}
    </article>
  );
}

/** The QR image the server draws, on the white it needs around it to be read. */
function TicketCode({ ticket, className }: { ticket: Ticket; className: string }) {
  const t = useMessages("tickets").order;
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    ticketsApi.qrSrc(ticket.id).then(
      (next) => {
        if (live) setSrc(next);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [ticket.id]);

  return (
    <span className={cx("grid place-items-center overflow-hidden rounded-xs bg-white text-zinc-600", className)}>
      {failed ? (
        <span role="status" className="grid justify-items-center gap-2 text-center text-xs">
          <RefreshIcon />
          {t.qrFailed}
        </span>
      ) : src ? (
        <Image
          src={src}
          alt={fill(t.qr, { code: ticket.code })}
          width={288}
          height={288}
          unoptimized
          // At the gate there may be no connection: every code is there from the start.
          loading="eager"
          className="arrive size-full"
          onError={() => setFailed(true)}
        />
      ) : (
        <Spinner />
      )}
    </span>
  );
}
