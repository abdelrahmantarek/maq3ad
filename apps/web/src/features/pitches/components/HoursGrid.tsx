"use client";

import type { CSSProperties } from "react";
import { useTurn } from "@/components/motion/use-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { Price } from "@/components/ui/price";
import { cx } from "@/lib/cx";
import { formatDay, localDateOf } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import type { AvailabilityDay, Slot, SlotStatus } from "../api";
import { groupSlots } from "../domain/days";
import { useLabels } from "../hooks/use-labels";

/* Columns follow the text size: enlarged text gets fewer, wider hours. */
const grid = "grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2 md:grid-cols-[repeat(auto-fill,minmax(7.25rem,1fr))] md:gap-2.5";
const cell = "min-h-12.5 rounded-control border md:min-h-16.5";

type Look = SlotStatus | "selected";

const looks: Record<Look, string> = {
  free: "border-line bg-surface text-text shadow-pill hover:border-line-strong hover:bg-accent-soft",
  selected: "action border-transparent shadow-pill",
  mine: "border-dashed border-accent-line bg-accent-soft text-accent-text",
  taken: "border-line-soft bg-surface-2 text-subtle",
  past: "border-line-soft bg-transparent text-subtle",
  blocked: "border-dashed border-line bg-transparent text-subtle",
};

/** The hours of one day. An hour that cannot be booked stays readable and says why. */
export function HoursGrid({
  day,
  timeZone,
  currency,
  selected,
  onTap,
}: {
  day: AvailabilityDay;
  timeZone: string;
  currency: string;
  /** The chosen hours, in order. */
  selected: readonly Slot[];
  onTap: (slot: Slot) => void;
}) {
  const locale = useLocale();
  const t = useMessages("pitches").schedule;
  const page = useTurn<HTMLDivElement>(day.date);

  return (
    <div ref={page} className="grid gap-3 md:gap-5">
      {groupSlots(day, timeZone).map(({ part, slots }) => {
        const first = slots[0];
        const next = first ? formatDay(localDateOf(first.startsAt, timeZone), locale, "weekday") : "";
        const over = slots.every((slot) => slot.status === "past");
        return (
          <section key={part} className="grid gap-1.5 md:gap-2">
            <h3 className="flex flex-wrap items-baseline gap-x-3 text-xs text-muted md:text-sm">
              {fill(t.parts[part], { day: next })}
              {over ? <span className="font-normal text-subtle">{t.partOver}</span> : null}
            </h3>
            {over ? null : (
              <ul className={grid}>
                {slots.map((slot) => (
                  <li key={slot.startsAt} className="grid">
                    <SlotButton
                      slot={slot}
                      timeZone={timeZone}
                      currency={currency}
                      turn={selected.indexOf(slot)}
                      onTap={onTap}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SlotButton({
  slot,
  timeZone,
  currency,
  turn,
  onTap,
}: {
  slot: Slot;
  timeZone: string;
  currency: string;
  /** Its place among the chosen hours, or -1: they settle one after the other. */
  turn: number;
  onTap: (slot: Slot) => void;
}) {
  const locale = useLocale();
  const t = useMessages("pitches").schedule;
  const labels = useLabels(timeZone);
  const { status } = slot;
  const free = status === "free";
  const selected = turn >= 0;
  const look: Look = selected ? "selected" : status;

  return (
    <button
      type="button"
      data-slot={slot.startsAt}
      data-status={look}
      aria-pressed={free ? selected : undefined}
      aria-disabled={free ? undefined : true}
      onClick={() => {
        if (free) onTap(slot);
        else toast({ message: t.reasons[status] });
      }}
      className={cx(
        cell,
        "relative grid content-center justify-items-center px-1 py-1.5 text-center press md:gap-0.5 md:py-2",
        selected && "pick",
        looks[look],
      )}
      style={selected ? ({ "--i": turn } as CSSProperties) : undefined}
    >
      <span className={cx("leading-tight font-bold whitespace-nowrap tabular-nums", status === "taken" && "line-through")}>
        {labels.time(slot.startsAt)}
      </span>
      {free ? (
        <span
          className={cx(
            "flex flex-wrap justify-center gap-x-1 text-xs",
            selected ? "text-green-muted" : slot.peak ? "font-bold text-warn" : "text-muted",
          )}
        >
          {/* On the narrowest phones the price goes under the word, and the dot has nothing to divide. */}
          {slot.peak ? (
            <span aria-hidden="true">
              {t.peak}
              <span className="max-[22rem]:hidden"> ·</span>
            </span>
          ) : null}
          <Price minor={slot.totalMinor} currency={currency} locale={locale} />
        </span>
      ) : (
        <span className="text-xs">{t.status[status]}</span>
      )}
      {/* Part of the content, not a label: the button's name then starts with what is on it. */}
      <span className="sr-only">
        {fill(!free ? t.slotUntil : slot.peak ? t.slotPeak : t.slotFree, {
          to: labels.time(slot.endsAt),
          status: t.status[look],
        })}
      </span>
    </button>
  );
}

/** Holds the place of a full day, so the page under it does not move when the hours arrive. */
export function HoursSkeleton({ slots }: { slots: number }) {
  return (
    <div aria-hidden="true" className="grid gap-2">
      <Skeleton className="h-5 w-24" />
      <div className={grid}>
        {Array.from({ length: slots }, (_, index) => (
          <Skeleton key={index} turn={index} className={cx(cell, "border-transparent")} />
        ))}
      </div>
    </div>
  );
}
