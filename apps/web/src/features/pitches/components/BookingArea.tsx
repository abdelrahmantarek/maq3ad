"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button, LinkButton, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PitchIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { ActionBar, sectionTitle } from "@/components/ui/page";
import { GoOn } from "@/components/ui/go-on";
import { Price } from "@/components/ui/price";
import { LoadingRegion } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { zoneName } from "@/i18n/zones";
import { isApiError } from "@/lib/api";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill, plural } from "@/lib/text";
import { pitchesApi, type PitchDetail, type Slot } from "../api";
import { checkoutPath } from "../domain/booking";
import { chooseDay, dayState, nextOpenDay } from "../domain/days";
import { focusOnScreen } from "../domain/focus";
import { isBookable, longestRun, selectedSlots, selectionTotal, tapSlot, type Selection } from "../domain/selection";
import { useAvailability } from "../hooks/use-availability";
import { rememberBooking, rememberQuote } from "../hooks/use-booking";
import { useIntent, withSession } from "../hooks/use-intent";
import { useLabels } from "../hooks/use-labels";
import { useOpenBooking } from "../hooks/use-open-booking";
import { useProblemText } from "../hooks/use-problem-text";
import { replaceUrlSearch, useUrlSearch } from "../hooks/use-url-search";
import { BookingSummary } from "./BookingSummary";
import { DayStrip, DayStripSkeleton } from "./DayStrip";
import { HoursGrid, HoursSkeleton } from "./HoursGrid";
import { OpenBookingNotice } from "./OpenBookingNotice";

type Chosen = Selection & { date: string };

/** Answers that mean the hours on screen are out of date. */
const staleAnswers = [
  "slot_unavailable",
  "slot_in_past",
  "outside_opening_hours",
  "too_far_ahead",
  "invalid_slot_start",
];

/**
 * Days, hours and the booking in the making. Everything here depends on this moment, so it
 * is fetched in the browser; `children`, the pitch's details, come prerendered.
 */
export function BookingArea({ pitch, children }: { pitch: PitchDetail; children: ReactNode }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const router = useRouter();
  const zone = pitch.facility.timeZone;
  const labels = useLabels(zone);
  const problemText = useProblemText();

  const wantedDay = new URLSearchParams(useUrlSearch()).get("day");
  const { data, error: loadError, reload } = useAvailability({
    pitchId: pitch.id,
    timeZone: zone,
    bookAheadDays: pitch.policy.bookAheadDays,
  });
  const open = useOpenBooking(pitch.id, data);
  const [selection, setSelection] = useState<Chosen | null>(null);
  const [refused, setRefused] = useState<{ text: string; toBookings?: boolean; again?: boolean } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const { busy, run } = useIntent();
  const [leaving, startLeaving] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);

  const day = data ? chooseDay(data.days, wantedDay) : null;
  const today = data?.days[0]?.date ?? "";
  const max = pitch.maxSlots;

  // The hours are refreshed while the page is open: a choice only stands while it is free.
  const kept = selection && selection.date === day?.date ? selection : null;
  const chosen = day && kept && isBookable(day.slots, kept, max) ? kept : null;
  const slots = day ? selectedSlots(day.slots, chosen) : [];
  const [first, last] = [slots[0], slots.at(-1)];
  const lost =
    day !== null && kept !== null && !chosen && selectedSlots(day.slots, kept).some(({ status }) => status !== "mine");
  /** Nothing is wrong with the choice, so this stands by the button that is to be pressed again. */
  const failed = refused?.again ? refused.text : null;
  const message = refused && !refused.again ? refused : lost ? { text: t.schedule.lost } : null;
  const working = busy !== null || leaving;
  /** Staff took the pitch off the site after this page was made. */
  const closed = isApiError(loadError, "not_found");

  function selectDay(date: string) {
    setSelection(null);
    setRefused(null);
    replaceUrlSearch(`?day=${date}`);
  }

  function tap(slot: Slot) {
    if (!day || working) return;
    setRefused(null);
    const result = tapSlot(day.slots, chosen, slot.startsAt, max);
    if (result.limitReached) toast({ message: fill(t.schedule.limit, { hours: plural(locale, max, t.hours) }) });
    setSelection(result.selection && { ...result.selection, date: day.date });
  }

  async function book() {
    if (!chosen) return;
    const total = selectionTotal(slots);
    const wish = { pitchId: pitch.id, startsAt: chosen.startsAt, slots: chosen.count };
    setRefused(null);
    try {
      await run("book", wish, async (requestId) => {
        const booking = await withSession(() => pitchesApi.createBooking({ ...wish, requestId }));
        rememberBooking(booking);
        rememberQuote(booking.id, total);
        startLeaving(() => {
          // The choice is now a booking: coming back must not find it still chosen.
          setSelection(null);
          router.push(localePath(locale, checkoutPath(booking.id)), { transitionTypes: ["forward"] });
        });
      });
    } catch (error) {
      const code = isApiError(error) ? error.code : "";
      if (staleAnswers.includes(code)) {
        await reload();
        setSelection(null);
        setRefused({ text: problemText(error) });
        focusOnScreen(heading.current);
      } else if (code === "pitch_inactive") {
        await reload();
        focusOnScreen(heading.current);
      } else if (code === "too_many_holds") {
        setRefused({ text: problemText(error), toBookings: true });
        focusOnScreen(heading.current);
      } else {
        // Not a toast: on a phone it would lie over the button.
        setRefused({ text: problemText(error), again: true });
      }
    }
  }

  async function retry() {
    setRetrying(true);
    await reload();
    setRetrying(false);
  }

  const longestDay = Math.max(...pitch.openingHours.map(({ opens, closes }) => hoursBetween(opens, closes)), 1);

  // On a phone these are parts of the page's own column, for the bar at the end: see ActionBar.
  return (
    <div className="grid gap-8 max-md:contents md:grid-cols-[minmax(0,1fr)_18rem] md:gap-x-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-10">
      <section aria-labelledby="schedule-title" data-pitch={pitch.id} className="grid content-start gap-2 md:gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="schedule-title" ref={heading} tabIndex={-1} className={cx(sectionTitle, "scroll-mt-24 outline-none")}>
            {t.schedule.pickDay}
          </h2>
          <p className="text-xs text-muted md:text-sm">{fill(t.schedule.zone, { zone: zoneName(zone, locale) })}</p>
        </div>

        {message ? (
          <Notice
            tone="warn"
            live
            action={
              message.toBookings ? (
                <LinkButton variant="secondary" size="sm" href={localePath(locale, "/bookings")}>
                  {t.errors.goToBookings}
                </LinkButton>
              ) : null
            }
          >
            {message.text}
          </Notice>
        ) : null}
        {open.booking ? (
          <OpenBookingNotice
            key={open.booking.id}
            booking={open.booking}
            onReleased={() => {
              open.forget();
              void reload();
            }}
          />
        ) : null}

        {data && day ? (
          <div className="arrive grid gap-3 md:gap-5">
            <DayStrip days={data.days} selected={day.date} onSelect={selectDay} />
            {loadError ? (
              <Notice
                tone="warn"
                action={
                  <Button variant="secondary" size="sm" busy={retrying} onClick={retry}>
                    {t.schedule.refresh}
                  </Button>
                }
              >
                {t.schedule.refreshFailed}
              </Notice>
            ) : null}
            <div className="grid gap-x-4 md:gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 id="hours-title" className={cx(sectionTitle, "scroll-mt-24")}>
                  {t.schedule.times}
                </h2>
                <p className="text-xs font-bold text-muted md:text-sm">{labels.day(day.date, today)}</p>
              </div>
              {/* On a phone the bar at the bottom says so. */}
              <p className="text-sm text-muted max-md:hidden">{t.schedule.timesText}</p>
            </div>
            {dayState(day) === "open" ? null : (
              <ClosedDay
                title={dayState(day) === "full" ? t.schedule.fullTitle : t.schedule.closedTitle}
                next={nextOpenDay(data.days, day.date)?.date ?? null}
                onSelect={selectDay}
              />
            )}
            <HoursGrid
              day={day}
              timeZone={zone}
              currency={pitch.currency}
              selected={slots}
              onTap={tap}
            />
          </div>
        ) : closed ? (
          <div role="status">
            <EmptyState
              icon={<PitchIcon />}
              title={t.errors.pitch_inactive}
              headingLevel={3}
              action={<LinkButton href={localePath(locale, "/pitches")}>{t.checkout.browse}</LinkButton>}
            />
          </div>
        ) : loadError ? (
          <ErrorState error={loadError} title={t.schedule.errorTitle} onRetry={retry} busy={retrying} />
        ) : (
          <LoadingRegion label={t.schedule.loading} className="grid gap-4">
            <DayStripSkeleton days={Math.min(pitch.policy.bookAheadDays, 14)} />
            <HoursSkeleton slots={longestDay} />
          </LoadingRegion>
        )}
      </section>

      <aside
        aria-labelledby="summary-title"
        hidden={closed}
        // A phone has the bar to say that nothing is chosen yet.
        className={cx(slots.length === 0 && "max-md:hidden", "md:row-span-2 md:sticky md:top-[calc(var(--mq-header-h)+1.25rem)] md:self-start")}
      >
        <Card className="grid gap-3">
          <h2 id="summary-title" className="text-xl">
            {t.summary.title}
          </h2>
          <BookingSummary
            pitch={pitch}
            date={day?.date ?? null}
            slots={slots}
            longest={day && chosen ? longestRun(day.slots, chosen.startsAt, max) : 0}
            now={data ? Date.parse(data.serverTime) : 0}
            onCount={(count) => chosen && setSelection({ ...chosen, count })}
            onBook={book}
            busy={working}
            problem={failed}
          />
        </Card>
      </aside>

      <div className="min-w-0">{children}</div>

      <ActionBar className={cx("grid gap-1 p-2.5!", closed ? "hidden" : "md:hidden")}>
        {first && last && day ? (
          <>
            {failed ? (
              <p role="alert" className="drop px-0.5 text-sm font-bold text-danger">
                {failed}
              </p>
            ) : null}
            <p className="flex flex-wrap justify-between gap-x-3 px-0.5 text-xs text-muted">
              <span className="font-bold text-text">{t.summary.chosen}</span>
              <span>
                {labels.shortDay(day.date, today)} · {labels.range(first.startsAt, last.endsAt)}
              </span>
            </p>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-1.5 px-0.5">
              <p className="grid text-xs text-muted">
                {t.summary.totalWithFees}
                <Price
                  rolling
                  minor={selectionTotal(slots)}
                  currency={pitch.currency}
                  locale={locale}
                  className="justify-self-start text-3xl leading-tight! font-bold text-success"
                />
              </p>
              <Button size="lg" busy={working} onClick={book} className="pick grow whitespace-nowrap max-[22rem]:[&_.mq-trail]:hidden">
                {working ? t.summary.booking : t.summary.book}
                {working ? null : <GoOn />}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3 px-0.5">
            <p className="grid text-xs text-muted">
              <span className="text-sm font-bold text-text">{t.summary.pick}</span>
              {t.summary.pickText}
            </p>
            <a href="#hours-title" className={buttonClass("secondary", "sm", "whitespace-nowrap")}>
              {t.summary.chooseTime}
            </a>
          </div>
        )}
      </ActionBar>
    </div>
  );
}

function ClosedDay({
  title,
  next,
  onSelect,
}: {
  title: string;
  next: string | null;
  onSelect: (date: string) => void;
}) {
  const locale = useLocale();
  const t = useMessages("pitches").schedule;
  return (
    <Notice
      title={title}
      action={
        next ? (
          <Button variant="secondary" size="sm" onClick={() => onSelect(next)}>
            {fill(t.nextOpen, { day: formatDay(next, locale, "dateLong") })}
          </Button>
        ) : null
      }
    >
      {next ? null : t.noneOpen}
    </Notice>
  );
}

function hoursBetween(opens: string, closes: string): number {
  const hour = (time: string) => Number(time.slice(0, 2));
  const length = hour(closes) - hour(opens);
  return length > 0 ? length : length + 24;
}
