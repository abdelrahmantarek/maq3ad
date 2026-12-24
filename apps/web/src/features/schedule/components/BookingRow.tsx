"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ClockIcon, MapPinIcon } from "@/components/ui/icons";
import { Price } from "@/components/ui/price";
import { pick } from "@/i18n";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { ScheduleItem } from "../api";
import { dayOf, phaseOf } from "../domain/agenda";
import { DateLeaf, ItemStatus, KindBadge, NoticeBadge, TimeRange, useQuantityText } from "./item-parts";

/**
 * One booking in a list. The whole row opens it; anything in `footer` sits above that link
 * and keeps its own action.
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
  const t = useMessages("schedule");
  const quantity = useQuantityText();
  const phase = now === null ? "ahead" : phaseOf(item, now);
  const over = phase === "ended" || phase === "void";
  return (
    <article
      className={cx(
        "relative grid h-full grid-cols-1 content-start gap-3 rounded-card border p-4 transition-[background-color,border-color] sm:p-5",
        "hover:border-accent-line hover:bg-surface-2 has-[h3_a:focus-visible]:border-accent-line",
        tone === "warn" ? "border-warn-line bg-surface" : "border-line-soft bg-surface",
      )}
    >
      <div className="flex gap-3 sm:gap-4">
        <DateLeaf item={item} muted={over} />
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-5">
          <div className="grid min-w-0 content-start gap-1">
            <div className="flex flex-wrap gap-1.5">
              <KindBadge kind={item.kind} />
              {item.notice ? <NoticeBadge notice={item.notice} /> : null}
            </div>
            <h3 className={cx("text-lg", over && "text-muted")}>
              <Link
                href={localePath(locale, item.path)}
                className="outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-accent-text"
              >
                {pick(item.title, locale)}
              </Link>
            </h3>
            <p className="text-sm text-muted">{pick(item.subtitle, locale)}</p>
            <p className="flex items-start gap-1.5 text-sm">
              <ClockIcon className="mt-1 size-4 text-subtle" />
              <span>
                <span className="sr-only">{formatDay(dayOf(item), locale)} </span>
                <TimeRange item={item} />
              </span>
            </p>
            <p className="flex items-start gap-1.5 text-sm text-muted">
              <MapPinIcon className="mt-1 size-4 text-subtle" />
              <span>
                {pick(item.place.name, locale)}
                {locale === "ar" ? "، " : ", "}
                {pick(item.place.city, locale)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:grid sm:content-between sm:justify-items-end sm:text-end">
            <ItemStatus item={item} now={now} />
            <p className="text-sm text-muted">
              {quantity(item)}
              {/* An amount beside a hold that was never completed would read as money paid. */}
              {item.status === "expired" ? null : (
                <>
                  {" · "}
                  <Price minor={item.totalMinor} currency={item.currency} locale={locale} className="font-bold text-text" />
                  <span className="sr-only"> {t.item.totalNote}</span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
      {footer ? <div className="relative z-10 border-t border-line-soft pt-3">{footer}</div> : null}
    </article>
  );
}
