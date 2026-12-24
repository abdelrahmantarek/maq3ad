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
const grid = "grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2 md:grid-cols-[repeat(auto-fill,minmax(6rem,1fr))]";
const cell = "min-h-14 rounded-seat border md:min-h-16";

type Look = SlotStatus | "selected";

const looks: Record<Look, string> = {
  free: "border-pitch bg-pitch-soft text-text hover:border-pitch-text",
  selected: "border-accent bg-accent text-accent-ink",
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
    <div ref={page} className="grid gap-5">
      {groupSlots(day, timeZone).map(({ part, slots }) => {
        const first = slots[0];
        const next = first ? formatDay(localDateOf(first.startsAt, timeZone), locale, "weekday") : "";
        const over = slots.every((slot) => slot.status === "past");
        return (
          <section key={part} className="grid gap-2">
            <h4 className="flex flex-wrap items-baseline gap-x-3 text-sm text-muted">
              {fill(t.parts[part], { day: next })}
              {over ? <span className="font-normal text-subtle">{t.partOver}</span> : null}
            </h4>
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
        "relative grid content-center justify-items-center gap-0.5 px-1 py-2 text-center press",
        selected && "pick",
        looks[look],
      )}
      style={selected ? ({ "--i": turn } as CSSProperties) : undefined}
    >
      {slot.peak && free ? (
        <span aria-hidden="true" className={cx("absolute end-2 top-2 size-1.5 rounded-full", selected ? "bg-accent-ink" : "bg-warn")} />
      ) : null}
      <span className="leading-tight font-bold whitespace-nowrap tabular-nums">{labels.time(slot.startsAt)}</span>
      <span className="text-xs">
        {free ? <Price minor={slot.totalMinor} currency={currency} locale={locale} /> : t.status[status]}
      </span>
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

/** What each look means; the hours also say it in words. */
export function HoursLegend() {
  const t = useMessages("pitches").schedule;
  const entries: Look[] = ["free", "selected", "taken", "mine"];
  return (
    <ul aria-label={t.legend} className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {entries.map((look) => (
        <li key={look} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cx("size-3.5 rounded-xs border", looks[look])} />
          {t.status[look]}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="mx-1 size-1.5 rounded-full bg-warn" />
        {t.peak}
      </li>
    </ul>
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
