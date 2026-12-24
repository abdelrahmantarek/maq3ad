"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { BookingStatusPill } from "@/components/booking/booking-status";
import { HoldTimer } from "@/components/booking/hold-timer";
import { useJustPaid } from "@/components/booking/just-paid";
import { Button, LinkButton, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { CalendarIcon, CopyIcon, InfoIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { toast } from "@/components/ui/toast";
import { Words } from "@/components/ui/words";
import { zoneName } from "@/i18n/zones";
import { useNow } from "@/lib/clock";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import { plural } from "@/lib/text";
import { pitchesApi, type PitchBooking } from "../api";
import { checkoutPath, pitchPath, unpaidDeadline } from "../domain/booking";
import { useBooking, type BookingState } from "../hooks/use-booking";
import { BookingFallback } from "./BookingFallback";
import { BookingPrice, BookingTime, Fact } from "./BookingFacts";
import { CancelDialog } from "./CancelDialog";
import { ChangeNoticeCard } from "./ChangeNoticeCard";
import { MoveDialog } from "./MoveDialog";
import { PitchArt } from "./PitchArt";

/** One booking in any state: what it is, what it cost and what can still be done with it. */
export function PitchBookingView({ bookingId }: { bookingId: string }) {
  const t = useMessages("pitches").booking;
  const state = useBooking(bookingId);
  const { booking } = state;
  const [waited] = useState(booking === null);
  if (!booking) return <BookingFallback state={state} label={t.loading} />;
  return <Details booking={booking} state={state} waited={waited} />;
}

type OpenDialog = "cancel" | "move" | null;

/** A place in the moment after a payment, counted in steps (styles/motion.css). */
const turn = (d: number) => ({ "--d": d }) as CSSProperties;

function Details({ booking, state, waited }: { booking: PitchBooking; state: BookingState; waited: boolean }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [changes, setChanges] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);

  // Straight from the payment the lights come up on the pitch. On any later visit they are on.
  const justPaid = useJustPaid(booking.id);

  // What a change led to is told at the top; the buttons that made it are far below, or gone.
  useEffect(() => {
    if (changes === 0) return;
    title.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [changes]);
  const changed = () => setChanges((n) => n + 1);

  const { status, pitch } = booking;
  const confirmed = status === "confirmed";
  const unpaid = unpaidDeadline(booking) !== null;
  const over = status === "completed" || status === "noShow" || status === "cancelled" || status === "expired";

  return (
    <div className={cx("grid gap-6", waited && "arrive")}>
      <Heading booking={booking} state={state} title={title} justPaid={justPaid} changed={changes > 0} />
      {booking.changeNotice ? (
        <ChangeNoticeCard booking={booking} state={state} onDecline={() => setDialog("cancel")} />
      ) : null}

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-6">
          <Card padded={false} className="overflow-hidden">
            <div className="relative overflow-hidden">
              <PitchArt
                sport={pitch.sport}
                surface={pitch.surface}
                className={cx("aspect-[4/1]", justPaid && "lights-up")}
              />
              {justPaid ? <span className="sheen" style={turn(12)} aria-hidden="true" /> : null}
            </div>
            <Reference code={booking.code} />
            <dl className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
              <Fact label={t.booking.when}>
                <BookingTime booking={booking} />
              </Fact>
              <Fact label={t.booking.where}>
                <span className="block font-bold">{pitch.name[locale]}</span>
                {pitch.facility.name[locale] === pitch.name[locale] ? null : (
                  <span className="block text-sm text-muted">{pitch.facility.name[locale]}</span>
                )}
                <span className="block text-sm text-muted">{pitch.facility.address[locale]}</span>
              </Fact>
              <Fact label={t.booking.duration}>{plural(locale, booking.slots, t.hours)}</Fact>
              {booking.players ? (
                <Fact label={t.booking.players}>{plural(locale, booking.players, t.playersCount)}</Fact>
              ) : null}
              {booking.contact ? (
                <Fact label={t.booking.contact}>
                  {booking.contact.name}
                  <bdi dir="ltr" className="block text-sm text-muted rtl:text-right">
                    {formatPhone(booking.contact.phone)}
                  </bdi>
                </Fact>
              ) : null}
              {booking.note ? (
                <Fact label={t.booking.note}>
                  <span className="whitespace-pre-line">{booking.note}</span>
                </Fact>
              ) : null}
            </dl>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          {confirmed ? <StartsIn booking={booking} /> : null}
          <Card className="grid gap-4">
            <BookingPrice booking={booking} title={t.checkout.summary} />
            {booking.payment?.status === "succeeded" || booking.payment?.status === "refunded" ? (
              <p className="text-sm text-muted">
                {booking.payment.status === "succeeded" ? t.booking.paidDemo : t.booking.refundedDemo}
              </p>
            ) : null}
          </Card>
          <div className="grid gap-2.5">
            {confirmed ? <CalendarLink booking={booking} /> : null}
            {over ? (
              <LinkButton block href={localePath(locale, pitchPath(pitch.slug))}>
                {t.booking.bookAgain}
              </LinkButton>
            ) : null}
            <LinkButton block variant="secondary" href={localePath(locale, "/bookings")}>
              {t.booking.allBookings}
            </LinkButton>
            {over ? null : (
              <LinkButton block variant="ghost" href={localePath(locale, pitchPath(pitch.slug))}>
                {t.booking.viewPitch}
              </LinkButton>
            )}
          </div>
        </div>
      </div>

      {confirmed || unpaid ? (
        <Manage booking={booking} onCancel={() => setDialog("cancel")} onMove={() => setDialog("move")} />
      ) : null}

      <CancelDialog
        open={dialog === "cancel" && booking.canCancel}
        booking={booking}
        state={state}
        onClose={() => setDialog(null)}
        onDone={changed}
      />
      {booking.canReschedule ? (
        <MoveDialog
          open={dialog === "move"}
          booking={booking}
          state={state}
          onClose={() => setDialog(null)}
          onDone={changed}
        />
      ) : null}
    </div>
  );
}

function Heading({
  booking,
  state,
  title: heading,
  justPaid,
  changed,
}: {
  booking: PitchBooking;
  state: BookingState;
  title: RefObject<HTMLHeadingElement | null>;
  justPaid: boolean;
  /** The visitor changed the booking on this page: its state settles into the new one. */
  changed: boolean;
}) {
  const locale = useLocale();
  const t = useMessages("pitches").booking;
  const { status, refundedMinor, pricing } = booking;
  const deadline = unpaidDeadline(booking);

  const words: Record<PitchBooking["status"], { title: string; text: ReactNode }> = {
    held: { title: t.heldTitle, text: t.heldText },
    pendingPayment: { title: t.pendingTitle, text: t.pendingText },
    confirmed: { title: t.confirmedTitle, text: t.confirmedText },
    completed: { title: t.completedTitle, text: null },
    noShow: { title: t.noShowTitle, text: null },
    expired: { title: t.expiredTitle, text: t.expiredText },
    cancelled: {
      title: t.cancelledTitle,
      text: refundedMinor ? (
        <RichText
          text={t.cancelledRefund}
          values={{
            total: (
              <Price minor={refundedMinor} currency={pricing.currency} locale={locale} className="font-bold text-text" />
            ),
          }}
        />
      ) : (
        t.cancelledFree
      ),
    },
  };
  const { title, text } = words[status];

  return (
    <header className="grid gap-4">
      <div className="grid justify-items-start gap-2">
        <BookingStatusPill
          key={status}
          status={status}
          className={justPaid && !changed ? "stamp [--d:6]" : changed ? "pick" : undefined}
        />
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-3xl outline-none"
          data-load={justPaid ? "words" : undefined}
          style={justPaid ? turn(1) : undefined}
        >
          {justPaid ? <Words text={title} /> : title}
        </h1>
        {text ? (
          <p
            className="max-w-prose text-muted"
            data-load={justPaid ? "up" : undefined}
            style={justPaid ? turn(4) : undefined}
          >
            {text}
          </p>
        ) : null}
      </div>
      {deadline ? (
        <div className="grid gap-3 sm:max-w-112">
          <HoldTimer kind={status === "held" ? "hold" : "payment"} expiresAt={deadline} onExpire={state.settle} />
          <LinkButton size="lg" href={localePath(locale, checkoutPath(booking.id))}>
            {t.continue}
          </LinkButton>
        </div>
      ) : null}
    </header>
  );
}

/** The reference sits right next to the word "demo", so no screenshot can separate them. */
function Reference({ code }: { code: string }) {
  const t = useMessages("pitches").booking;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      toast({ message: t.copied, tone: "success" });
    } catch {
      // Without permission the code can still be selected by hand.
    }
  }

  return (
    <div className="grid gap-2 border-y border-line-soft bg-surface-2 px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="grid">
          <span className="text-sm text-muted">{t.reference}</span>
          <bdi dir="ltr" className="text-xl font-bold tracking-wide tabular-nums select-all rtl:text-right">
            {code}
          </bdi>
        </p>
        <Button variant="secondary" size="sm" icon={<CopyIcon className="size-4" />} onClick={copy}>
          {t.copy}
        </Button>
      </div>
      <p className="flex items-start gap-2 text-sm text-warn">
        <InfoIcon className="mt-0.5 size-4" />
        {t.demo}
      </p>
    </div>
  );
}

function StartsIn({ booking }: { booking: PitchBooking }) {
  const t = useMessages("pitches").booking;
  const now = useNow();
  const started = now !== null && now >= Date.parse(booking.startsAt);
  return (
    <Card className="grid gap-3">
      <h2 className="text-lg">{started ? t.startedAlready : t.startsIn}</h2>
      {started ? null : <Countdown variant="board" to={booking.startsAt} />}
    </Card>
  );
}

function CalendarLink({ booking }: { booking: PitchBooking }) {
  const locale = useLocale();
  const t = useMessages("pitches").booking;
  const [href, setHref] = useState<string>();

  useEffect(() => {
    let wanted = true;
    void pitchesApi.calendarHref(booking, locale).then((address) => {
      if (wanted) setHref(address);
    });
    return () => {
      wanted = false;
    };
  }, [booking, locale]);

  return (
    <a href={href} download={`${booking.code}.ics`} className={buttonClass("primary", "md", "w-full")}>
      <CalendarIcon />
      {t.addToCalendar}
    </a>
  );
}

function Manage({ booking, onCancel, onMove }: { booking: PitchBooking; onCancel: () => void; onMove: () => void }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const { status, canCancel, canReschedule, cancelDeadlineAt, timeZone } = booking;
  const deadline = {
    deadline: (
      <DateTime
        iso={cancelDeadlineAt}
        timeZone={timeZone}
        locale={locale}
        format="dateTimeLong"
        className="font-bold text-text"
      />
    ),
    zone: zoneName(timeZone, locale),
  };
  // A change by the venue reopens cancellation; its own notice explains that.
  const inWindow = booking.cancellableAfterPayment;

  return (
    <section className="grid gap-4 border-t border-line-soft pt-6">
      <h2 className="text-xl">{t.booking.manage}</h2>
      {status !== "confirmed" ? null : inWindow ? (
        <p className="max-w-prose text-sm text-muted">
          <RichText text={t.booking.cancelUntil} values={deadline} />
        </p>
      ) : canCancel ? null : (
        <Notice>
          <RichText text={t.booking.cancelClosed} values={deadline} />
        </Notice>
      )}
      {canCancel || canReschedule ? (
        <div className="flex flex-wrap gap-2.5">
          {canReschedule ? (
            <Button variant="secondary" onClick={onMove}>
              {t.move.action}
            </Button>
          ) : null}
          {canCancel ? (
            <Button variant="secondary" className="text-danger!" onClick={onCancel}>
              {t.booking.cancel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
