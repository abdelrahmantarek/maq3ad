"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { rememberPaid } from "@/components/booking/just-paid";
import { useSlidingThumb } from "@/components/motion/use-motion";
import { HoldTimer } from "@/components/booking/hold-timer";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CheckIcon, ClockIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { zoneName } from "@/i18n/zones";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import type { PitchBooking } from "../api";
import { bookingPath, checkoutStep, pitchPath, unpaidDeadline } from "../domain/booking";
import { writeDraft } from "../domain/draft";
import { outdatedQuote, rememberBooking, useBooking } from "../hooks/use-booking";
import { useLabels } from "../hooks/use-labels";
import { useStepStart } from "../hooks/use-step-start";
import { BookingFallback } from "./BookingFallback";
import { BookingRows, Row } from "./BookingFacts";
import { CheckoutDetails } from "./CheckoutDetails";
import { CheckoutPayment } from "./CheckoutPayment";
import { ReleaseDialog } from "./ReleaseDialog";

/**
 * Finishing a held booking. The step on screen is always the state of the booking on the
 * server, so reloading, going back or a second tab can neither lose nor repeat anything.
 */
export function PitchCheckout({ bookingId }: { bookingId: string }) {
  const locale = useLocale();
  const t = useMessages("pitches").checkout;
  const router = useRouter();
  const state = useBooking(bookingId);
  const { booking } = state;
  const [waited] = useState(booking === null);
  const step = booking ? checkoutStep(booking.status) : null;
  /** The step this page opened on. Any other one came later, and has to be brought on screen. */
  const [opened, setOpened] = useState(step);
  if (opened === null && step !== null) setOpened(step);
  const replaced = opened !== null && step !== opened;

  // An already paid booking has nothing to finish: its own page replaces this one.
  const target = step === "done" ? localePath(locale, bookingPath(bookingId)) : null;
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  if (!booking || step === null || step === "done") return <BookingFallback state={state} label={t.loading} />;
  if (step === "ended") return <EndedBooking booking={booking} replaced={replaced} />;

  /** The paid booking is read first, so its page never opens on the unpaid one. */
  async function openPaid() {
    rememberPaid(bookingId);
    if (await state.reload()) return;
    rememberBooking(null);
    router.replace(localePath(locale, bookingPath(bookingId)));
  }

  const deadline = unpaidDeadline(booking);
  return (
    <div className={cx("grid gap-3.5 md:gap-6", waited && "arrive")}>
      <Steps current={step} />
      {deadline ? (
        <HoldTimer kind={step === "details" ? "hold" : "payment"} expiresAt={deadline} onExpire={state.settle} />
      ) : null}
      <PriceChange booking={booking} />
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-8">
        <aside aria-label={t.summary} className="md:order-last">
          <Summary booking={booking} onChange={state} />
        </aside>
        {step === "details" ? (
          <CheckoutDetails
            key={booking.id}
            booking={booking}
            onSaved={state.show}
            onStale={() => void state.reload()}
          />
        ) : (
          <CheckoutPayment
            booking={booking}
            replaced={replaced}
            onPaid={openPaid}
            onStale={() => void state.reload()}
          />
        )}
      </div>
    </div>
  );
}

/** The venue changed its price between the choice and the booking: never without a word. */
function PriceChange({ booking }: { booking: PitchBooking }) {
  const locale = useLocale();
  const t = useMessages("pitches").checkout;
  const before = outdatedQuote(booking);
  if (before === null) return null;
  const { currency, totalMinor } = booking.pricing;
  const amount = (minor: number) => (
    <Price minor={minor} currency={currency} locale={locale} className="font-bold text-text" />
  );
  return (
    <Notice tone="warn" live title={t.priceChanged}>
      <RichText text={t.priceChangedText} values={{ before: amount(before), after: amount(totalMinor) }} />
    </Notice>
  );
}

function Steps({ current }: { current: "details" | "payment" }) {
  const t = useMessages("pitches").checkout;
  const at = current === "details" ? 0 : 1;
  const row = useSlidingThumb<HTMLOListElement>(current);
  return (
    <ol ref={row} aria-label={t.steps} className="isolate flex flex-wrap gap-x-3.5 gap-y-2 text-xs md:gap-x-5 md:text-sm">
      {[t.stepDetails, t.stepPayment, t.stepDone].map((label, index) => (
        <li
          key={label}
          aria-current={index === at ? "step" : undefined}
          className={cx("flex items-center gap-1.5 md:gap-2", index === at ? "font-bold text-text" : "text-muted")}
        >
          <span
            aria-hidden="true"
            className={cx(
              "relative grid size-6 place-items-center rounded-seat text-xs transition-colors",
              index < at && "bg-accent-soft text-accent-text",
              index === at && "text-accent-ink",
              index > at && "border border-line",
            )}
          >
            {index === at ? (
              <span data-thumb="" className="absolute inset-0 -z-1 rounded-seat bg-accent" />
            ) : null}
            {index < at ? <CheckIcon className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current" />}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

function Summary({ booking, onChange }: { booking: PitchBooking; onChange: ReturnType<typeof useBooking> }) {
  const locale = useLocale();
  const t = useMessages("pitches").checkout;
  const labels = useLabels(booking.timeZone);
  const [givingUp, setGivingUp] = useState(false);
  const { contact } = booking;

  return (
    <Card className="grid gap-2.5 md:gap-4">
      <div className="grid gap-0.5">
        <h2 className="text-lg">{t.summary}</h2>
        <p className="text-sm text-muted">{t.allYouPay}</p>
      </div>
      <BookingRows booking={booking}>
        <Row label={t.pitch}>{booking.pitch.name[locale]}</Row>
        <Row label={t.day}>{formatDay(labels.dayOf(booking.startsAt), locale, "dateLong")}</Row>
        <Row label={t.time}>
          {labels.range(booking.startsAt, booking.endsAt)}
          <span className="block text-xs font-normal text-muted">{zoneName(booking.timeZone, locale)}</span>
        </Row>
        {contact ? (
          <Row label={t.bookingFor}>
            {contact.name}
            <bdi dir="ltr" className="block text-xs font-normal text-muted">
              {formatPhone(contact.phone)}
            </bdi>
          </Row>
        ) : null}
      </BookingRows>
      <div className="flex flex-wrap gap-2 border-t border-dashed border-line pt-2.5">
        {booking.status === "held" ? (
          <LinkButton
            variant="secondary"
            size="sm"
            href={localePath(locale, pitchPath(booking.pitch.slug, labels.dayOf(booking.startsAt)))}
          >
            {t.changeTime}
          </LinkButton>
        ) : null}
        <Button variant="ghost" size="sm" className={cx("text-muted!", booking.status !== "held" && "-ms-3.5 md:-ms-4")} onClick={() => setGivingUp(true)}>
          {t.giveUp}
        </Button>
      </div>
      <ReleaseDialog
        open={givingUp}
        booking={booking}
        onClose={() => setGivingUp(false)}
        onReleased={(next) => {
          writeDraft(booking.id, null);
          onChange.show(next);
        }}
        onOutdated={() => void onChange.reload()}
      />
    </Card>
  );
}

function EndedBooking({ booking, replaced }: { booking: PitchBooking; replaced: boolean }) {
  const locale = useLocale();
  const all = useMessages("pitches");
  const t = all.checkout;
  const labels = useLabels(booking.timeZone);
  const expired = booking.status === "expired";
  const refunded = booking.refundedMinor !== null;
  const start = useStepStart(replaced);
  return (
    <div ref={start} className="scroll-mt-20 [&_h2]:outline-none">
      <EmptyState
        icon={<ClockIcon />}
        title={expired ? t.expiredTitle : t.cancelledTitle}
        action={
          <>
            <LinkButton href={localePath(locale, pitchPath(booking.pitch.slug, labels.dayOf(booking.startsAt)))}>
              {t.chooseAgain}
            </LinkButton>
            {refunded ? (
              <LinkButton variant="secondary" href={localePath(locale, bookingPath(booking.id))}>
                {all.booking.metaTitle}
              </LinkButton>
            ) : null}
          </>
        }
      >
        {expired ? all.booking.expiredText : refunded ? null : t.cancelledText}
      </EmptyState>
    </div>
  );
}
