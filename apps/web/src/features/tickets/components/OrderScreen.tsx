"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookingStatusPill } from "@/components/booking/booking-status";
import { HoldTimer } from "@/components/booking/hold-timer";
import { useJustPaid } from "@/components/booking/just-paid";
import { usePresence } from "@/components/motion/use-motion";
import { Button, buttonClass, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CalendarIcon, LockIcon, TicketIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Page, sectionTitle } from "@/components/ui/page";
import { Price } from "@/components/ui/price";
import { RichText } from "@/components/ui/rich-text";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/features/matches/components/BackLink";
import { MatchHead } from "@/features/matches/components/MatchHead";
import { matchName, placeName, roundName } from "@/features/matches/domain/names";
import { isApiError } from "@/lib/api";
import { useNow } from "@/lib/clock";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import { plural } from "@/lib/text";
import { ticketsApi, type Ticket, type TicketOrder } from "../api";
import { neverConfirmed } from "../domain/order";
import { useOrder } from "../use-order";
import { Row, Rows, SeatsAndTotal } from "./BookingSummary";
import { CancelDialog, CancelRules } from "./CancelOrder";
import { OrderChange } from "./OrderChange";
import { TicketCard } from "./TicketCard";

/** A booking and its tickets, in whatever state it is. */
export function OrderScreen({ id }: { id: string }) {
  const { order, error, busy, reload, replace } = useOrder(id);
  if (order) return <OrderView order={order} onChange={replace} onOutdated={reload} />;
  if (error) return <NoOrder error={error} busy={busy} onRetry={reload} />;
  return <OrderFallback />;
}

function AllBookings() {
  const t = useMessages("tickets").order;
  return <BackLink href={localePath(useLocale(), "/bookings")}>{t.allBookings}</BackLink>;
}

export function OrderFallback() {
  const t = useMessages("common").ui;
  return (
    <Page>
      <div className="grid gap-3">
        <AllBookings />
        <LoadingRegion label={t.loading} className="grid gap-4 md:gap-8">
          <Skeleton className="h-65 w-full rounded-card md:h-112" />
          <Skeleton turn={1} className="h-72 w-full rounded-card" />
        </LoadingRegion>
      </div>
    </Page>
  );
}

function NoOrder({ error, busy, onRetry }: { error: unknown; busy: boolean; onRetry: () => void }) {
  const t = useMessages("tickets").order;
  const locale = useLocale();
  const bookings = (variant: "primary" | "secondary") => (
    <LinkButton href={localePath(locale, "/bookings")} variant={variant}>
      {t.allBookings}
    </LinkButton>
  );
  const status = isApiError(error) ? error.status : 0;
  return (
    <Page width="narrow">
      <h1 className="sr-only">{t.title}</h1>
      {status === 401 ? (
        <EmptyState
          icon={<LockIcon />}
          title={t.signInTitle}
          action={<LinkButton href={localePath(locale, "/login")}>{t.signIn}</LinkButton>}
        >
          {t.signInText}
        </EmptyState>
      ) : status === 404 || status === 403 || status === 400 ? (
        <EmptyState icon={<TicketIcon />} title={t.notFoundTitle} action={bookings("primary")}>
          {t.notFoundText}
        </EmptyState>
      ) : (
        <ErrorState error={error} onRetry={onRetry} busy={busy} action={bookings("secondary")} />
      )}
    </Page>
  );
}

function OrderView({
  order,
  onChange,
  onOutdated,
}: {
  order: TicketOrder;
  onChange: (order: TicketOrder) => void;
  onOutdated: () => void;
}) {
  const messages = useMessages("tickets");
  const t = messages.order;
  const names = useMessages("matches");
  const common = useMessages("common");
  const locale = useLocale();
  const now = useNow();
  const [cancelling, setCancelling] = useState(false);
  const [givenUp, setGivenUp] = useState(false);
  // Straight from the payment the page opens with the good news; later visits are quiet.
  const justPaid = useJustPaid(order.id);
  const [openedAs] = useState(order.status);
  const { match, status, pricing } = order;
  const { stadium } = match;
  const upcoming = now === null || Date.parse(match.kickoffAt) > now;
  const live = status === "confirmed" || status === "pendingPayment";
  const incomplete = neverConfirmed(order);
  const cancellable = usePresence(live);
  const changed = status !== openedAs;
  const again = localePath(locale, match.salesStatus === "onSale" ? `/matches/${match.slug}/seats` : "/matches");
  const date = (iso: string) => (
    <DateTime iso={iso} timeZone={stadium.timeZone} locale={locale} format="dateTimeLong" showZone />
  );
  const reference = (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
      <p className="text-muted">
        {t.code}{" "}
        <bdi dir="ltr" className="font-bold tracking-wide whitespace-nowrap text-text">
          {order.code}
        </bdi>
      </p>
      <BookingStatusPill
        key={status}
        status={incomplete ? "expired" : status}
        className={changed ? "pick" : justPaid ? "stamp [--d:8]" : undefined}
      />
    </div>
  );

  // What came of cancelling is told at the top; the button that did it is far below, and gone.
  useEffect(() => {
    if (givenUp) window.scrollTo({ top: 0 });
  }, [givenUp]);

  return (
    <Page>
      <div className="arrive grid grid-cols-1 gap-4 md:gap-8">
        <div className="hidden md:-mb-6 md:grid">
          <AllBookings />
        </div>

        <OrderChange
          order={order}
          onDone={onChange}
          onCancel={() => setCancelling(true)}
          onOutdated={onOutdated}
        />
        {status === "expired" ? (
          <Notice title={t.expiredTitle} className={changed ? "drop" : undefined} action={<BookAgain href={again} />}>
            {t.expiredText}
          </Notice>
        ) : null}
        {status === "cancelled" && incomplete ? (
          <Notice title={t.incompleteTitle} className={changed ? "drop" : undefined} action={<BookAgain href={again} />}>
            {t.incompleteText}
          </Notice>
        ) : status === "cancelled" ? (
          <Notice title={t.cancelledTitle} className={changed ? "drop" : undefined} action={<BookAgain href={again} />}>
            {order.cancelledAt ? (
              <p>
                <RichText text={t.cancelledOn} values={{ date: date(order.cancelledAt) }} />
              </p>
            ) : null}
            {order.refundedMinor ? (
              <p>
                <RichText
                  text={t.refunded}
                  values={{ total: <Price minor={order.refundedMinor} currency={pricing.currency} locale={locale} /> }}
                />
              </p>
            ) : null}
          </Notice>
        ) : null}

        {justPaid && status === "confirmed" ? (
          <Booked order={order}>{reference}</Booked>
        ) : (
          <MatchHead match={match} round={false} counting={status === "confirmed" && upcoming ? t.kickoffIn : null}>
            {reference}
          </MatchHead>
        )}

        {/* Nothing but its details is left of an order that was never completed: no second column. */}
        <div className={cx("flex flex-col gap-5 md:gap-8", !incomplete && "lg:grid lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-10")}>
          {incomplete ? null : (
            // One after the other on a phone: the codes, what to do with them, what was booked, and last how to give it up.
            <div className="max-lg:contents lg:grid lg:gap-10">
              {status === "pendingPayment" && order.paymentDueAt ? (
                <section className="grid gap-3 md:gap-4">
                  <div className="grid gap-1">
                    <h2 className={sectionTitle}>{t.pendingTitle}</h2>
                    <p className="text-sm text-muted">{t.pendingText}</p>
                  </div>
                  <HoldTimer expiresAt={order.paymentDueAt} kind="payment" onExpire={onOutdated} />
                  <LinkButton
                    href={`${localePath(locale, `/checkout/tickets/${match.slug}`)}?order=${encodeURIComponent(order.id)}`}
                    size="lg"
                    block
                  >
                    {t.pay}
                  </LinkButton>
                  <Button variant="ghost" size="sm" className="justify-self-center text-danger! hover:bg-danger-soft" onClick={() => setCancelling(true)}>
                    {t.cancel.button}
                  </Button>
                </section>
              ) : null}
              {order.tickets.length > 0 ? <Tickets tickets={order.tickets} /> : null}
              {status === "confirmed" && upcoming ? (
                <div className="max-lg:order-last">
                  <CancelRules order={order} onCancel={() => setCancelling(true)} />
                </div>
              ) : null}
            </div>
          )}

          <aside aria-label={t.contact} className="grid gap-4">
            {status === "confirmed" && upcoming ? (
              <div className="grid gap-2.5 sm:max-lg:auto-cols-fr sm:max-lg:grid-flow-col">
                {justPaid ? (
                  <>
                    <LinkButton href={localePath(locale, "/bookings")} block>
                      {t.toBookings}
                    </LinkButton>
                    <LinkButton href={localePath(locale, "/calendar")} variant="secondary" block>
                      {t.toCalendar}
                    </LinkButton>
                  </>
                ) : null}
                <CalendarLink orderId={order.id} version={order.version} quiet={justPaid} />
              </div>
            ) : null}
            <Card padded={false} className="px-3 py-1.5 pb-3 md:px-5 md:py-3 md:pb-5">
              <h2 className="pt-2 text-lg">{t.contact}</h2>
              <Rows className={incomplete ? undefined : "border-b border-dashed border-line"}>
                <Row label={messages.checkout.competition}>{roundName(match, locale, names)}</Row>
                <Row label={common.contact.name}>{order.contact.name}</Row>
                <Row label={common.contact.phone}>
                  <bdi dir="ltr">{formatPhone(order.contact.phone)}</bdi>
                </Row>
                <Row label={t.bookedAt}>{date(order.createdAt)}</Row>
              </Rows>
              {/* An amount beside an order that was never completed would read as money paid. */}
              {incomplete ? null : <SeatsAndTotal seats={order.seats} pricing={pricing} />}
            </Card>
          </aside>
        </div>
      </div>
      {cancellable ? (
        <CancelDialog
          order={order}
          open={cancelling && live}
          onClose={() => setCancelling(false)}
          onDone={(next) => {
            onChange(next);
            setGivenUp(true);
          }}
          onOutdated={onOutdated}
        />
      ) : null}
    </Page>
  );
}

/**
 * The moment the booking is made, said large and read out first. What was booked is in words here,
 * so that a phone shows the first ticket's code without scrolling.
 */
function Booked({ order, children }: { order: TicketOrder; children: ReactNode }) {
  const t = useMessages("tickets").order;
  const names = useMessages("matches");
  const locale = useLocale();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const { match, seats } = order;
  return (
    <Card as="section" padded={false} className="printed grid justify-items-center gap-2 p-3 text-center md:gap-4 md:p-8">
      <span className="stamp grid size-11 place-items-center rounded-full bg-accent-soft text-green md:size-17">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="size-6 md:size-9"
        >
          <path d="m5 12.5 4.5 4.5L19 7.5" pathLength="1" className="draw [--d:3]" />
        </svg>
      </span>
      <h1 ref={title} tabIndex={-1} className="text-3xl outline-none">
        {plural(locale, seats.length, t.booked)}
      </h1>
      <div className="grid gap-0.5 text-sm text-muted md:gap-1 md:text-base">
        <p className="font-bold text-text">{matchName(match, locale, names)}</p>
        <p>
          <DateTime
            iso={match.kickoffAt}
            timeZone={match.stadium.timeZone}
            locale={locale}
            format="dateTimeLong"
            showZone
          />
        </p>
        <p>{placeName(match.stadium, locale, names)}</p>
      </div>
      {children}
    </Card>
  );
}

/**
 * A ticket for each seat. A phone shows one at a time, whole, with the edge of the next beside it:
 * they are leafed through sideways, as at the gate.
 */
function Tickets({ tickets }: { tickets: readonly Ticket[] }) {
  const t = useMessages("tickets").order;
  const several = tickets.length > 1;
  return (
    <section className="grid grid-cols-1 gap-2.5 md:gap-5">
      <h2 className={sectionTitle}>{t.tickets}</h2>
      <ul
        className={cx(
          "grid gap-3 md:gap-4",
          several &&
            // `relative`: words for screen readers are placed, and would stick out of a row that is not their frame.
            "no-scrollbar relative max-md:-mx-(--mq-gutter) max-md:snap-x max-md:snap-mandatory max-md:scroll-px-(--mq-gutter) max-md:auto-cols-[calc(100%-1.75rem)] max-md:grid-flow-col max-md:overflow-x-auto max-md:px-(--mq-gutter) max-md:pb-5 max-md:-mb-5",
        )}
      >
        {tickets.map((ticket) => (
          <li key={ticket.id} className="snap-start">
            <TicketCard ticket={ticket} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BookAgain({ href }: { href: string }) {
  const t = useMessages("tickets").order;
  return (
    <LinkButton href={href} size="sm" variant="secondary">
      {t.bookAgain}
    </LinkButton>
  );
}

/** The match for the visitor's own calendar app; a new file after every change. */
function CalendarLink({ orderId, version, quiet }: { orderId: string; version: number; quiet: boolean }) {
  const t = useMessages("tickets").order;
  const locale = useLocale();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    ticketsApi.calendarHref(orderId, locale).then(
      (next) => {
        if (live) setHref(next);
      },
      // Without the file the rest of the booking is as useful as before.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [orderId, version, locale]);

  return href ? (
    <a href={href} download="maq3ad.ics" className={buttonClass(quiet ? "ghost" : "secondary", "md", "arrive w-full")}>
      <CalendarIcon />
      {t.addToCalendar}
    </a>
  ) : (
    <Skeleton className="h-9 w-full rounded-full md:h-11.5" />
  );
}
