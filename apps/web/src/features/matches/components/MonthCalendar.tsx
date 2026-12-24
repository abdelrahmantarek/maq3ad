"use client";

import { settle } from "@/components/motion/play";
import { useTurn } from "@/components/motion/use-motion";
import { IconButton } from "@/components/ui/button";
import { ChevronEndIcon, ChevronStartIcon } from "@/components/ui/icons";
import { useNow } from "@/lib/clock";
import { cx } from "@/lib/cx";
import { formatDay, formatNumber, localDateOf } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill, plural } from "@/lib/text";
import { addMonths, monthWeeks } from "../domain/month";

/**
 * A month as a block of seats: days with a match are seats, the chosen one is lit. Only
 * days with a match can be pressed; pressing the chosen one again shows every day.
 */
export function MonthCalendar({
  month,
  range,
  counts,
  day,
  timeZone,
  onMonth,
  onDay,
}: {
  /** YYYY-MM */
  month: string;
  /** First and last month worth turning to. */
  range: [string, string];
  /** Matches per day (YYYY-MM-DD). */
  counts: ReadonlyMap<string, number>;
  day: string | null;
  timeZone: string;
  onMonth: (month: string) => void;
  onDay: (day: string | null) => void;
}) {
  const t = useMessages("matches");
  const locale = useLocale();
  const now = useNow();
  const today = now === null ? null : localDateOf(new Date(now).toISOString(), timeZone);
  const weeks = monthWeeks(month);
  const page = useTurn<HTMLTableElement>(month);

  return (
    <section aria-label={t.calendar.title} className="grid gap-3 rounded-card border border-line-soft bg-surface p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <IconButton
          label={t.calendar.previous}
          icon={<ChevronStartIcon />}
          disabled={month <= range[0]}
          onClick={() => onMonth(addMonths(month, -1))}
        />
        <h2 className="text-lg" aria-live="polite">
          {formatDay(`${month}-01`, locale, "monthYear")}
        </h2>
        <IconButton
          label={t.calendar.next}
          icon={<ChevronEndIcon />}
          disabled={month >= range[1]}
          onClick={() => onMonth(addMonths(month, 1))}
        />
      </div>
      <table ref={page} className="w-full table-fixed border-separate border-spacing-1 text-center">
        <thead>
          <tr>
            {weeks[0]!.map(({ date }) => (
              <th key={date} scope="col" className="pb-1 text-xs whitespace-nowrap font-normal text-muted">
                <abbr title={formatDay(date, locale, "weekday")} className="no-underline">
                  {shortWeekday(date, locale)}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]!.date}>
              {week.map(({ date, inMonth }) => {
                const count = inMonth ? (counts.get(date) ?? 0) : 0;
                const number = inMonth ? formatNumber(Number(date.slice(8)), locale) : "";
                const ring = date === today && inMonth && "outline-1 -outline-offset-1 outline-line-control";
                return (
                  <td key={date} className="p-0">
                    {count > 0 ? (
                      <button
                        type="button"
                        aria-pressed={date === day}
                        aria-label={fill(t.calendar.day, {
                          date: formatDay(date, locale, "dateLong"),
                          count: plural(locale, count, t.filters.count),
                        })}
                        onClick={(event) => {
                          settle(event.currentTarget);
                          onDay(date === day ? null : date);
                        }}
                        className={cx(
                          "h-11 w-full rounded-seat text-sm font-bold press",
                          date === day
                            ? "bg-accent text-accent-ink"
                            : "border border-accent-line bg-accent-soft text-accent-text hover:bg-surface-3",
                          ring,
                        )}
                      >
                        {number}
                      </button>
                    ) : (
                      <span className={cx("grid h-11 place-items-center rounded-seat text-sm text-subtle", ring)}>
                        {number}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted">{t.calendar.hint}</p>
    </section>
  );
}

/** Arabic weekdays differ after the article, so one letter is not enough to tell them apart. */
function shortWeekday(date: string, locale: "ar" | "en"): string {
  const name = formatDay(date, locale, "weekday");
  return locale === "ar" ? name.replace(/^ال/, "") : name.slice(0, 3);
}
