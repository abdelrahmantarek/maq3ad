"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { TicketCut } from "@/components/ui/ticket";
import { cx } from "@/lib/cx";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { ScheduleItem } from "../api";
import { neverConfirmed, phaseOf } from "../domain/agenda";
import { textOf } from "../domain/names";
import { Emblem, ItemFacts, ItemFoot, ItemStatus, KindBadge, NoticeBadge } from "./item-parts";

/**
 * One booking in a list, the same card for a match and for a pitch. The whole card opens it;
 * a `footer` takes the place of reference and total, lies above that link and keeps its own
 * action.
 */
export function BookingRow({
  item,
  now,
  tone = "plain",
  footer,
}: {
  item: ScheduleItem;
  now: number | null;
  tone?: "plain" | "warn";
  footer?: ReactNode;
}) {
  const locale = useLocale();
  const phase = now === null ? "ahead" : phaseOf(item, now);
  const over = phase === "ended" || phase === "void";
  return (
    <Card
      as="article"
      padded={false}
      className={cx("relative flex h-full flex-col press-card", tone === "warn" && "border-warn-line")}
    >
      <div className="grid flex-1 grid-cols-1 content-start gap-2 p-3 md:gap-2.5 md:p-5 md:pb-4">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <KindBadge kind={item.kind} />
          <div className="flex flex-wrap gap-1.5">
            {item.notice ? <NoticeBadge notice={item.notice} /> : null}
            <ItemStatus item={item} now={now} />
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Emblem item={item} muted={over} />
          <h3 className={cx("min-w-0 text-xl", over && "text-muted")}>
            <Link
              href={localePath(locale, item.path)}
              className="outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-focus"
            >
              {textOf(item.title, locale)}
            </Link>
          </h3>
        </div>
        <ItemFacts item={item} />
      </div>
      {footer ? (
        <>
          <TicketCut />
          <div className="relative z-10 px-3 py-2.5 md:px-5 md:py-4">{footer}</div>
        </>
      ) : item.code || !neverConfirmed(item) ? (
        <>
          <TicketCut />
          <ItemFoot item={item} />
        </>
      ) : null}
    </Card>
  );
}
