"use client";

import { Fragment, useEffect, useEffectEvent, useRef, useState } from "react";
import { useNow } from "@/lib/clock";
import { formatClock, milestoneBetween, remainingOf } from "@/lib/countdown";
import { cx } from "@/lib/cx";
import { Digits } from "./digits";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";

export type CountdownProps = {
  /** The moment it ends, an ISO instant from the API. */
  to: string;
  /**
   * "clock": 09:59 in running text, for deadlines of minutes.
   * "board": a scoreboard of days, hours, minutes and seconds, for a match or a booking.
   */
  variant?: "clock" | "board";
  /** Called once when the time runs out while the countdown is on screen. */
  onEnd?: () => void;
  /** Tells screen readers at five minutes, one minute and the end. For deadlines only. */
  announce?: boolean;
  className?: string;
};

/**
 * Time left on the server's clock. Before the page is live (and in prerendered HTML) it
 * holds its place with dashes, so nothing moves when the numbers arrive.
 */
export function Countdown({ to, variant = "clock", onEnd, announce = false, className }: CountdownProps) {
  const now = useNow(to);
  const target = Date.parse(to);
  const left = now === null ? null : Math.max(0, target - now);

  return (
    <>
      {variant === "clock" ? (
        <ClockFace left={left} className={className} />
      ) : (
        <Board left={left} className={className} />
      )}
      <Milestones key={to} left={left} onEnd={onEnd} announce={announce} />
    </>
  );
}

function ClockFace({ left, className }: { left: number | null; className?: string }) {
  const locale = useLocale();
  return (
    <span role="timer" className={cx("inline-block min-w-[5ch] text-center font-bold tabular-nums", className)}>
      <bdi dir="ltr">
        <Digits text={left === null ? "––:––" : formatClock(left, locale)} />
      </bdi>
    </span>
  );
}

function Board({ left, className }: { left: number | null; className?: string }) {
  const locale = useLocale();
  const t = useMessages("common").time;
  const parts = left === null ? null : remainingOf(left);
  const cells = [
    { label: t.days, value: parts?.days },
    { label: t.hours, value: parts?.hours },
    { label: t.minutes, value: parts?.minutes },
    { label: t.seconds, value: parts?.seconds },
  ];
  return (
    // Left to right in both languages, like the scoreboard: days first, seconds last.
    <div
      role="timer"
      dir="ltr"
      className={cx("flex w-full max-w-64 items-start justify-center gap-1 text-center sm:gap-1.5 md:max-w-76", className)}
    >
      {cells.map((cell, index) => (
        <Fragment key={cell.label}>
          {index > 0 ? (
            <span aria-hidden="true" className="pt-1 text-lg leading-7 font-bold text-line-control md:pt-1.5 md:text-xl md:leading-9">
              :
            </span>
          ) : null}
          <span className="grid min-w-0 flex-1 gap-0.5 md:gap-1">
            <bdi
              dir="ltr"
              className="rounded-control bg-board py-1 text-xl leading-7 font-bold text-board-ink md:py-1.5 md:text-[1.625rem] md:leading-9"
            >
              <Digits text={cell.value === undefined ? "––" : formatNumber(cell.value, locale, 2)} />
            </bdi>
            <span dir="auto" className="text-xs text-muted">
              {cell.label}
            </span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}

/** Watches the time left and speaks at the milestones; the digits themselves stay silent. */
function Milestones({ left, onEnd, announce }: { left: number | null; onEnd?: () => void; announce: boolean }) {
  const t = useMessages("common").time;
  const before = useRef<number | null>(null);
  const [spoken, setSpoken] = useState("");
  const end = useEffectEvent(() => onEnd?.());

  useEffect(() => {
    if (left === null) return;
    // Already over when it came on screen: still an end, so the page can react to it.
    const milestone = before.current === null ? (left === 0 ? "ended" : null) : milestoneBetween(before.current, left);
    before.current = left;
    if (milestone === null) return;
    setSpoken({ fiveMinutes: t.fiveMinutesLeft, oneMinute: t.oneMinuteLeft, ended: t.ended }[milestone]);
    if (milestone === "ended") end();
  }, [left, t]);

  if (!announce) return null;
  return (
    <span role="status" aria-live="polite" className="sr-only">
      {spoken}
    </span>
  );
}
