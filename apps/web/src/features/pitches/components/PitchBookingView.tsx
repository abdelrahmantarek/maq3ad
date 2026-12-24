"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { BookingStatusPill } from "@/components/booking/booking-status";
import { HoldTimer } from "@/components/booking/hold-timer";
import { EntryCode } from "@/components/booking/entry-code";
import { useJustPaid } from "@/components/booking/just-paid";
import { ShareButton } from "@/components/booking/share-button";
import { unbroken, type ShareContent } from "@/components/booking/share-content";
import { SuccessMark } from "@/components/booking/success-mark";
import { ViewablePicture } from "@/components/media/viewable-picture";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { DateTime } from "@/components/ui/date-time";
import { CalendarIcon, CopyIcon, MapPinIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { sectionTitle } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { Ticket, TicketCut } from "@/components/ui/ticket";
import { toast } from "@/components/ui/toast";
import { Words } from "@/components/ui/words";
import { zoneName } from "@/i18n/zones";
import { useNow } from "@/lib/clock";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import { fill, plural } from "@/lib/text";
import { pitchesApi, type PitchBooking } from "../api";
import { checkoutPath, neverConfirmed, pitchPath, unpaidDeadline } from "../domain/booking";
import { photoOf } from "../domain/photo";
import { useBooking, type BookingState } from "../hooks/use-booking";
import { useLabels } from "../hooks/use-labels";
import { BookingFallback } from "./BookingFallback";
import { BookingRows, BookingTime, Row } from "./BookingFacts";
import { CancelDialog } from "./CancelDialog";
import { ChangeNoticeCard } from "./ChangeNoticeCard";
import { MoveDialog } from "./MoveDialog";
import { PitchArt } from "./PitchArt";
import { SportIcon } from "./SportIcon";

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
  const name = pitch.name[locale];
  const confirmed = status === "confirmed";
  const unpaid = unpaidDeadline(booking) !== null;
  const incomplete = neverConfirmed(booking);
  const moment = justPaid && confirmed && changes === 0;
  const over = status === "completed" || status === "noShow" || status === "cancelled" || status === "expired";

  return (
    <div className={cx("grid gap-4 md:gap-7", waited && "arrive")}>
      <Heading booking={booking} state={state} title={title} moment={moment} />
      {booking.changeNotice ? (
        <ChangeNoticeCard booking={booking} state={state} onDecline={() => setDialog("cancel")} />
      ) : null}

      {/* On wide screens what to do next stands beside the booking, from its top. */}
      <div className="grid content-start gap-4 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-x-8 md:gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Ticket className="overflow-clip">
          <ViewablePicture images={[{ src: photoOf(pitch.slug, pitch.sport).src, alt: name }]} label={fill(t.detail.viewPicture, { name })}>
            <PitchArt
              slug={pitch.slug}
              sport={pitch.sport}
              sizes="(min-width: 80rem) 50rem, (min-width: 48rem) 60vw, 94vw"
              className={cx("aspect-[3/1]", moment && "settle-in max-md:aspect-[4/1]")}
            />
          </ViewablePicture>
          <div className="grid gap-1.5 p-3.5 md:gap-2 md:p-5">
            {/* Said large above, the moment it becomes true: a phone has the code to show instead. */}
            <div className={cx("flex flex-wrap items-center justify-between gap-2", moment && "max-md:hidden")}>
              <Badge icon={<SportIcon sport={pitch.sport} className="size-3.5" />}>{t.booking.kind}</Badge>
              <BookingStatusPill
                key={status}
                status={incomplete ? "expired" : status}
                className={changes > 0 ? "pick" : moment ? "stamp [--d:6]" : undefined}
              />
            </div>
            <h2 className="text-xl md:text-2xl">
              <Link href={localePath(locale, pitchPath(pitch.slug))} className="hover:underline hover:underline-offset-4">
                {name}
              </Link>
            </h2>
            <p>
              <BookingTime booking={booking} />
            </p>
            <p className="flex items-center gap-1 text-sm text-muted">
              <MapPinIcon className="size-4" />
              {pitch.facility.address[locale]}
            </p>
          </div>
          <TicketCut />
          {confirmed ? <Entry booking={booking} /> : <Reference code={booking.code} />}
        </Ticket>

        <div className="grid content-start gap-4 md:col-start-2 md:row-span-3 md:row-start-1 md:gap-6">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2.5">
            {over ? (
              <LinkButton block className="col-span-full" href={localePath(locale, pitchPath(pitch.slug))}>
                {t.booking.bookAgain}
              </LinkButton>
            ) : null}
            <LinkButton block variant="secondary" href={localePath(locale, "/bookings")}>
              {t.booking.inBookings}
            </LinkButton>
            <LinkButton block variant="secondary" href={localePath(locale, "/calendar")}>
              {t.booking.inCalendar}
            </LinkButton>
          </div>
          {confirmed ? <StartsIn booking={booking} /> : null}
        </div>

        <Card className="grid gap-1">
          <h2 className="text-lg">{t.checkout.summary}</h2>
          <BookingRows booking={booking} priced={!incomplete}>
            <Row label={t.booking.duration}>{plural(locale, booking.slots, t.hours)}</Row>
            {booking.players ? (
              <Row label={t.booking.players}>{plural(locale, booking.players, t.playersCount)}</Row>
            ) : null}
            {booking.contact ? (
              <Row label={t.booking.contact}>
                {booking.contact.name}
                <bdi dir="ltr" className="block text-xs font-normal text-muted">
                  {formatPhone(booking.contact.phone)}
                </bdi>
              </Row>
            ) : null}
            {booking.note ? (
              <Row label={t.booking.note}>
                <span className="font-normal whitespace-pre-line">{booking.note}</span>
              </Row>
            ) : null}
          </BookingRows>
        </Card>

        {confirmed || unpaid ? (
          <Manage booking={booking} onCancel={() => setDialog("cancel")} onMove={() => setDialog("move")} />
        ) : null}
      </div>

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
  moment,
}: {
  booking: PitchBooking;
  state: BookingState;
  title: RefObject<HTMLHeadingElement | null>;
  /** It was booked a second ago: the page opens as good news. */
  moment: boolean;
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
  const incomplete = neverConfirmed(booking);
  const { title, text } =
    incomplete && status === "cancelled" ? { title: t.incompleteTitle, text: t.incompleteText } : words[status];

  return (
    <header className="grid gap-3 md:gap-4">
      <div className={cx("grid gap-1", moment ? "justify-items-center text-center" : "justify-items-start")}>
        {moment ? <SuccessMark /> : null}
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-3xl outline-none"
          data-load={moment ? "words" : undefined}
          style={moment ? turn(3) : undefined}
        >
          {moment ? <Words text={t.doneTitle} /> : title}
        </h1>
        {text ? (
          <p
            className="max-w-prose text-muted"
            data-load={moment ? "up" : undefined}
            style={moment ? turn(5) : undefined}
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

/** What is shown at the pitch, as a picture and in letters, and the way to pass the booking on. */
function Entry({ booking }: { booking: PitchBooking }) {
  const t = useMessages("pitches").booking;
  const content = useShareContent(booking);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 p-3.5 pt-3 md:gap-x-12 md:p-5">
      <EntryCode
        id={booking.id}
        load={pitchesApi.qrSrc}
        code={booking.code}
        codeLabel={t.reference}
        alt={fill(t.qr, { code: booking.code })}
        enlarge={t.enlarge}
        title={t.reference}
        hint={t.showAtPitch}
      />
      <div className="grid min-w-28 flex-1 gap-2.5 sm:max-w-52">
        <ShareButton content={content} className="max-md:px-2" />
        <CopyReference code={booking.code} />
      </div>
    </div>
  );
}

function useShareContent(booking: PitchBooking): ShareContent {
  const locale = useLocale();
  const t = useMessages("pitches").booking;
  const { when, where } = useMessages("common").share;
  const labels = useLabels(booking.timeZone);
  const { pitch, startsAt, endsAt, timeZone, code, id } = booking;
  const day = formatDay(labels.dayOf(startsAt), locale, "dateLong");
  return {
    title: pitch.name[locale],
    rows: [
      { label: when, value: `${day}\n${labels.range(startsAt, endsAt)} ${unbroken(zoneName(timeZone, locale))}` },
      { label: where, value: pitch.facility.address[locale] },
    ],
    entry: { src: () => pitchesApi.qrSrc(id), code, hint: t.showAtPitch },
    path: localePath(locale, pitchPath(pitch.slug)),
    file: code,
  };
}

function CopyReference({ code }: { code: string }) {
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
    <Button variant="secondary" className="max-md:px-2" icon={<CopyIcon className="size-4" />} onClick={copy}>
      {t.copy}
    </Button>
  );
}

/** The reference of a booking that is not, or no longer, one to turn up for. */
function Reference({ code }: { code: string }) {
  const t = useMessages("pitches").booking;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-2.5 md:px-5 md:py-4">
      <p className="grid">
        <span className="text-xs text-muted">{t.reference}</span>
        <bdi
          dir="ltr"
          className="text-xl font-bold tracking-widest text-green tabular-nums select-all md:text-2xl rtl:text-right"
        >
          {code}
        </bdi>
      </p>
      <CopyReference code={code} />
    </div>
  );
}

/** How long until it starts, and the way into the visitor's own calendar. */
function StartsIn({ booking }: { booking: PitchBooking }) {
  const t = useMessages("pitches").booking;
  const now = useNow();
  const started = now !== null && now >= Date.parse(booking.startsAt);
  return (
    <Card className="grid gap-2.5 md:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg">{started ? t.startedAlready : t.startsIn}</h2>
        <CalendarLink booking={booking} />
      </div>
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
    <a href={href} download={`${booking.code}.ics`} className={buttonClass("secondary", "sm")}>
      <CalendarIcon className="size-4" />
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
    <section className="grid gap-2.5 pt-2 md:gap-4">
      <h2 className={sectionTitle}>{t.booking.manage}</h2>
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
