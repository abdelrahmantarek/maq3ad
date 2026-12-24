"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { StatusPill, type Tone } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { RefreshIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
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
      className="grid overflow-hidden rounded-card border border-line-soft bg-surface sm:grid-cols-[1fr_auto]"
    >
      <div className="grid content-between gap-5 p-5">
        <dl className="grid grid-cols-3 gap-3">
          {[
            [t.block, blockText(seat.block, locale)],
            [t.row, formatNumber(seat.row, locale)],
            [t.seat, formatNumber(seat.number, locale)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-2xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="grid text-sm">
            <span className="text-xs text-muted">{t.ticketCode}</span>
            <bdi dir="ltr" className="font-bold tracking-wide">
              {ticket.code}
            </bdi>
          </p>
          <StatusPill tone={tones[status]}>{t.ticketStatus[status]}</StatusPill>
        </div>
      </div>
      {status === "cancelled" ? null : (
        <div className="grid content-center justify-items-center gap-2.5 border-t border-dashed border-line bg-surface-2 p-5 sm:w-56 sm:border-s sm:border-t-0">
          <button
            type="button"
            className="rounded-control press"
            aria-label={fill(t.enlarge, { seat: name })}
            onClick={() => setOpen(true)}
          >
            <TicketCode ticket={ticket} className="size-36" />
          </button>
          <p className="text-center text-xs font-bold text-warn">{t.demoTicket}</p>
          <Dialog open={open} onClose={() => setOpen(false)} title={name} size="sm">
            <div className="grid justify-items-center gap-3 pb-2 text-center">
              <TicketCode ticket={ticket} className="size-[min(18rem,70vw)]" />
              <p className="text-sm font-bold text-warn">{t.demoTicket}</p>
              <bdi dir="ltr" className="font-bold tracking-wide">
                {ticket.code}
              </bdi>
            </div>
          </Dialog>
        </div>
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
    <span className={cx("grid place-items-center overflow-hidden rounded-control bg-white p-2 text-zinc-600", className)}>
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
          className="arrive size-full"
          onError={() => setFailed(true)}
        />
      ) : (
        <Spinner />
      )}
    </span>
  );
}
