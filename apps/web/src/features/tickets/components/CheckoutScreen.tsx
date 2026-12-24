"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { ConsentCheckbox, useConsentForm } from "@/components/booking/consent-checkbox";
import { ContactFields, useContactForm } from "@/components/booking/contact-fields";
import { ConfirmPanel, type PayOutcome } from "@/components/booking/confirm-panel";
import { HoldTimer } from "@/components/booking/hold-timer";
import { rememberPaid } from "@/components/booking/just-paid";
import { PriceSummary } from "@/components/booking/price-summary";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SeatIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Page, PageHeader } from "@/components/ui/page";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { matchesApi, type MatchDetail } from "@/features/matches/api";
import { BackLink } from "@/features/matches/components/BackLink";
import { useLatest, type Snapshot } from "@/features/matches/use-latest";
import { isApiError } from "@/lib/api";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import { getSession, subscribeSession } from "@/lib/session-store";
import { fill, plural } from "@/lib/text";
import { ticketsApi, type TicketHold, type TicketOrder } from "../api";
import { findCheckout, type Checkout } from "../domain/checkout";
import { ticketErrorText, worded } from "../domain/errors";
import { forgetRequest, requestIdFor } from "../domain/intent";
import { seatText } from "../domain/seats";
import { MatchStrip } from "./MatchStrip";

/** Answers after which the seats or the order are no longer what the page shows. */
const outdated = ["hold_expired", "hold_not_found", "payment_expired", "payment_not_pending", "order_not_payable"];

/** Whether anybody is there to have kept seats, once the site has asked who the visitor is. */
function hasVisitor(): Promise<boolean> {
  return new Promise((resolve) => {
    const look = () => {
      const { status, user } = getSession();
      if (status === "loading") return;
      stop();
      // Without an answer it is the server's to say.
      resolve(status === "error" || user !== null);
    };
    const stop = subscribeSession(look);
    look();
  });
}

/** From kept seats to a paid booking: `?order=` picks up one that still waits for payment. */
export function CheckoutScreen({ slug, snapshot }: { slug: string; snapshot: Snapshot<MatchDetail> | null }) {
  const t = useMessages("tickets").checkout;
  const locale = useLocale();
  const router = useRouter();
  const orderId = useSearchParams().get("order");
  const { data: match, error, busy, reload } = useLatest(snapshot, () => matchesApi.getMatch(slug));
  const [found, setFound] = useState<Checkout | null>(null);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const matchId = match?.id;
  const seatsHref = localePath(locale, `/matches/${slug}/seats`);
  const openOrder = useEffectEvent((id: string) => router.replace(localePath(locale, `/bookings/tickets/${id}`)));

  useEffect(() => {
    if (!matchId) return;
    let live = true;
    findCheckout(ticketsApi, matchId, orderId, hasVisitor).then(
      (next) => {
        if (!live) return;
        if (next.kind === "settled") openOrder(next.order.id);
        else setFound(next);
      },
      (reason: unknown) => {
        if (live) setFailure({ error: reason });
      },
    );
    return () => {
      live = false;
      // Coming back to this page later must not show seats that are long gone.
      setFound(null);
      setFailure(null);
    };
  }, [matchId, orderId, attempt]);

  const again = () => setAttempt((n) => n + 1);

  if (error || failure) {
    return (
      <CheckoutFrame>
        <ErrorState error={error ?? failure?.error} onRetry={error ? reload : again} busy={busy} />
      </CheckoutFrame>
    );
  }
  if (!match || !found || found.kind === "settled") return <CheckoutFallback />;
  if (found.kind === "none") {
    return (
      <CheckoutFrame>
        <EmptyState
          icon={<SeatIcon />}
          title={t.nothingTitle}
          action={<LinkButton href={seatsHref}>{t.chooseSeats}</LinkButton>}
        >
          {t.nothingText}
        </EmptyState>
      </CheckoutFrame>
    );
  }
  return (
    <CheckoutForm
      match={match}
      hold={found.kind === "hold" ? found.hold : null}
      order={found.kind === "order" ? found.order : null}
      seatsHref={seatsHref}
      onOrder={(order) => setFound({ kind: "order", order })}
      onOutdated={again}
    />
  );
}

function CheckoutFrame({ children }: { children: React.ReactNode }) {
  const t = useMessages("tickets").checkout;
  return (
    <Page width="narrow">
      <PageHeader title={t.title} inBar />
      {children}
    </Page>
  );
}

export function CheckoutFallback() {
  const t = useMessages("tickets").checkout;
  const common = useMessages("common").ui;
  return (
    <Page>
      <PageHeader title={t.title} inBar />
      <LoadingRegion label={common.loading} className="grid gap-6 lg:grid-cols-[1fr_23rem]">
        <Skeleton className="h-112 w-full rounded-card" />
        <Skeleton turn={1} className="h-80 w-full rounded-card" />
      </LoadingRegion>
    </Page>
  );
}

function CheckoutForm({
  match,
  hold,
  order,
  seatsHref,
  onOrder,
  onOutdated,
}: {
  match: MatchDetail;
  /** Exactly one of the two is there. */
  hold: TicketHold | null;
  order: TicketOrder | null;
  seatsHref: string;
  onOrder: (order: TicketOrder) => void;
  onOutdated: () => void;
}) {
  const messages = useMessages("tickets");
  const t = messages.checkout;
  const common = useMessages("common");
  const locale = useLocale();
  const router = useRouter();
  const contact = useContactForm();
  const consent = useConsentForm();
  const [endedAt, setEndedAt] = useState<string | null>(null);
  const [startedWith] = useState(order);

  const deal = order ?? hold;
  const deadline = order ? order.paymentDueAt : hold?.expiresAt;
  if (!deal) return null;
  const over = deadline !== undefined && endedAt === deadline;
  const orderHref = (id: string) => localePath(locale, `/bookings/tickets/${id}`);

  /** Makes the order unless there is one, then pays for it. */
  async function pay(outcome: PayOutcome, requestId: string): Promise<"paid" | "declined"> {
    try {
      let current = order;
      if (!current) {
        const person = contact.validate();
        const acceptance = consent.validate();
        if (!hold || !person || !acceptance) throw new Error("The form was checked before the payment began");
        const wish = [match.id, hold.expiresAt, hold.seats.map((line) => line.seat), person];
        current = await ticketsApi.createOrder({
          matchId: match.id,
          requestId: await requestIdFor(wish),
          contact: person,
          acceptance,
        });
        forgetRequest();
        contact.clear();
        onOrder(current);
      }
      if (!current.payment) throw new Error("An order without a payment cannot be paid for");
      const { declined } = await ticketsApi.payDemo(current.payment.id, { outcome, requestId });
      if (declined) return "declined";
      toast({ message: t.paid, tone: "success" });
      rememberPaid(current.id);
      router.replace(orderHref(current.id));
      return "paid";
    } catch (error) {
      const text = ticketErrorText(error, messages.errors, common.errors);
      contact.showServerErrors(error);
      consent.handleError(error);
      if (isApiError(error) && outdated.includes(error.code)) {
        toast({ message: text, tone: "danger" });
        onOutdated();
      }
      throw worded(error, text);
    }
  }

  return (
    <Page>
      <PageHeader
        title={t.title}
        inBar
        back={
          order ? (
            <BackLink href={orderHref(order.id)}>{t.orderDetails}</BackLink>
          ) : (
            <BackLink href={seatsHref}>{t.back}</BackLink>
          )
        }
      />
      {/* One column on phones, where the time left stays in view on the way to the pay button. */}
      <div className="arrive flex flex-col gap-6 lg:grid lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-10">
        <aside
          aria-label={t.summary}
          className="max-lg:contents lg:sticky lg:top-[calc(var(--mq-header-h)+1.5rem)] lg:order-last lg:grid lg:gap-4"
        >
          {deadline ? (
            <HoldTimer
              expiresAt={deadline}
              kind={order ? "payment" : "hold"}
              onExpire={() => setEndedAt(deadline)}
              className="max-lg:sticky max-lg:top-[calc(var(--mq-header-h)+0.5rem)] max-lg:z-20 max-lg:bg-surface-2"
              expiredAction={
                <LinkButton href={seatsHref} size="sm" variant="secondary">
                  {t.chooseAgain}
                </LinkButton>
              }
            />
          ) : null}
          <Card className="grid gap-5">
            <MatchStrip match={match} />
            <PriceSummary
              title={t.summary}
              pricing={deal.pricing}
              lines={deal.seats.map((line) => ({
                key: String(line.seat),
                label: seatText(messages.seatLine, line, locale),
                detail: match.categories.find((item) => item.id === line.categoryId)?.name[locale],
                totalMinor: line.totalMinor,
              }))}
            />
          </Card>
        </aside>

        <div className="grid gap-8">
          {order ? (
            <section className={cx("grid gap-4", startedWith === null && "arrive")}>
              {over ? null : <Notice>{fill(t.pendingNote, { code: order.code })}</Notice>}
              <ContactLines name={order.contact.name} phone={order.contact.phone} />
              {/* Wider screens have it over the title; a phone's bar leads back to the seats. */}
              <LinkButton href={orderHref(order.id)} size="sm" variant="secondary" className="justify-self-start md:hidden">
                {t.orderDetails}
              </LinkButton>
            </section>
          ) : (
            <section className="grid gap-4">
              <h2 className="text-lg">{common.contact.title}</h2>
              <ContactFields form={contact} />
              <ConsentCheckbox form={consent} />
            </section>
          )}
          <CancellationNotice
            kind="tickets"
            totalMinor={deal.pricing.totalMinor}
            currency={deal.pricing.currency}
            deadline={deal.cancelDeadlineAt}
            timeZone={match.stadium.timeZone}
            cancellable={order ? Date.parse(order.cancelDeadlineAt) > Date.parse(order.serverTime) : (hold?.cancellableAfterPayment ?? false)}
          />
          {order || over ? null : (
            <p className="-mb-4 text-sm text-muted">{plural(locale, match.policy.paymentMinutes, t.payWindow)}</p>
          )}
          <ConfirmPanel
            totalMinor={deal.pricing.totalMinor}
            currency={deal.pricing.currency}
            disabled={over}
            beforePay={() => {
              if (order) return true;
              // Both are asked, so that everything missing is pointed out at once.
              const accepted = consent.validate() !== null;
              return contact.validate() !== null && accepted;
            }}
            onPay={pay}
          />
        </div>
      </div>
    </Page>
  );
}

export function ContactLines({ name, phone }: { name: string; phone: string }) {
  const t = useMessages("common").contact;
  return (
    <dl className="grid grid-cols-2 gap-4 text-sm">
      <div>
        <dt className="text-muted">{t.name}</dt>
        <dd className="font-bold">{name}</dd>
      </div>
      <div>
        <dt className="text-muted">{t.phone}</dt>
        <dd className="font-bold">
          <bdi dir="ltr">{formatPhone(phone)}</bdi>
        </dd>
      </div>
    </dl>
  );
}
