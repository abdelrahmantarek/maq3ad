"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { ConsentCheckbox, useConsentForm } from "@/components/booking/consent-checkbox";
import { ContactFields, useContactForm } from "@/components/booking/contact-fields";
import { ConfirmPanel, type PayOutcome } from "@/components/booking/confirm-panel";
import { HoldTimer } from "@/components/booking/hold-timer";
import { rememberPaid } from "@/components/booking/just-paid";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SeatIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { ActionBar, Page, PageHeader, sectionTitle } from "@/components/ui/page";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { matchesApi, type MatchDetail } from "@/features/matches/api";
import { BackLink } from "@/features/matches/components/BackLink";
import { TeamCrest } from "@/features/matches/components/TeamCrest";
import { matchName, placeName, roundName } from "@/features/matches/domain/names";
import { useLatest, type Snapshot } from "@/features/matches/use-latest";
import { ApiError, isApiError } from "@/lib/api";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { formatPhone } from "@/lib/phone";
import { localePath } from "@/lib/routes";
import { getSession, subscribeSession } from "@/lib/session-store";
import { fill, plural } from "@/lib/text";
import { ticketsApi, type TicketHold, type TicketOrder } from "../api";
import { buy, type Deal } from "../domain/buy";
import { findCheckout, type Checkout } from "../domain/checkout";
import { ticketErrorText, worded } from "../domain/errors";
import { Row, Rows, SeatsAndTotal } from "./BookingSummary";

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
  const messages = useMessages("tickets");
  const t = messages.checkout;
  const locale = useLocale();
  const router = useRouter();
  const orderId = useSearchParams().get("order");
  const { data: match, error, busy, reload } = useLatest(snapshot, () => matchesApi.getMatch(slug));
  const [found, setFound] = useState<Checkout | null>(null);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** How often the basket turned out to be another one, and whether that still has to be said. */
  const [changes, setChanges] = useState({ count: 0, told: true });

  const matchId = match?.id;
  const seatsHref = localePath(locale, `/matches/${slug}/seats`);
  const orderHref = (id: string) => localePath(locale, `/bookings/tickets/${id}`);
  const openOrder = useEffectEvent((id: string) => router.replace(orderHref(id)));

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

  /**
   * The basket was changed in another tab or on another device while this page showed it as it
   * was. The page takes over what is there now, and keeps what the visitor typed.
   */
  async function takeOver(id: string): Promise<void> {
    const next = await findCheckout(ticketsApi, id, orderId, hasVisitor);
    if (next.kind === "settled") {
      toast({ message: messages.errors.changed });
      router.replace(orderHref(next.order.id));
    } else if (next.kind === "none") {
      toast({ message: t.emptied, tone: "danger" });
      router.replace(seatsHref);
    } else {
      setFound(next);
      setChanges(({ count }) => ({ count: count + 1, told: false }));
    }
  }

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
      changes={changes.count}
      changed={!changes.told}
      onOrder={(order) => {
        setFound({ kind: "order", order });
        setChanges(({ count }) => ({ count, told: true }));
      }}
      onChanged={() => takeOver(match.id)}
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
  changes,
  changed,
  onOrder,
  onChanged,
  onOutdated,
}: {
  match: MatchDetail;
  /** Exactly one of the two is there. */
  hold: TicketHold | null;
  order: TicketOrder | null;
  seatsHref: string;
  /** Counts how often the basket was replaced by another one while this form was open. */
  changes: number;
  /** The seats and the amount are not the ones the visitor saw first, and that has to be said. */
  changed: boolean;
  onOrder: (order: TicketOrder) => void;
  /** Resolves once the page shows the basket as it is now, or is on its way elsewhere. */
  onChanged: () => Promise<void>;
  onOutdated: () => void;
}) {
  const messages = useMessages("tickets");
  const t = messages.checkout;
  const names = useMessages("matches");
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

  /** What the visitor agrees to by pressing the button now. */
  function onScreen(): Deal {
    if (order) return { kind: "order", order };
    const person = contact.validate();
    const acceptance = consent.validate();
    if (!hold || !person || !acceptance) throw new Error("The form was checked before the payment began");
    return { kind: "hold", hold, contact: person, acceptance };
  }

  async function pay(outcome: PayOutcome, requestId: string): Promise<"paid" | "declined"> {
    try {
      const result = await buy(ticketsApi, onScreen(), { outcome, requestId }, (made) => {
        contact.clear();
        onOrder(made);
      });
      if (result.kind === "changed") {
        await onChanged();
        throw new ApiError({ status: 409, code: "hold_changed", message: messages.errors.holdChanged });
      }
      if (result.kind === "declined") return "declined";
      rememberPaid(result.order.id);
      router.replace(orderHref(result.order.id));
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
        intro={t.intro}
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
      <div className="arrive flex flex-col gap-3.5 md:gap-6 lg:grid lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-10">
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
          {changed ? (
            <ChangedBasket key={changes} label={messages.errors.holdChanged} title={t.changedTitle}>
              {t.changedText}
            </ChangedBasket>
          ) : null}
          <Card as="section" padded={false} className="px-3 py-1.5 pb-3 md:px-5 md:py-3 md:pb-5">
            <h2 className="pt-2 text-lg max-md:sr-only">{t.summary}</h2>
            <Rows className="border-b border-dashed border-line">
              <Row label={t.match}>
                <span className="me-1.5 inline-flex -space-x-1 align-middle rtl:space-x-reverse" aria-hidden="true">
                  <TeamCrest team={match.home} locale={locale} className="size-5 md:size-6" />
                  <TeamCrest team={match.away} locale={locale} className="size-5 md:size-6" />
                </span>
                {matchName(match, locale, names)}
              </Row>
              <Row label={t.competition}>{roundName(match, locale, names)}</Row>
              <Row label={names.detail.when}>
                <DateTime
                  iso={match.kickoffAt}
                  timeZone={match.stadium.timeZone}
                  locale={locale}
                  format="dateTimeLong"
                  showZone
                />
              </Row>
              <Row label={names.detail.where}>{placeName(match.stadium, locale, names)}</Row>
            </Rows>
            <SeatsAndTotal seats={deal.seats} pricing={deal.pricing} categories={match.categories} />
          </Card>
        </aside>

        {/* No box of its own on a phone: the bar with the button sticks within the whole form then. */}
        <div className="max-md:contents md:grid md:gap-8">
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
              <h2 className={sectionTitle}>{common.contact.title}</h2>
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
            <p className="text-sm text-muted md:-mb-4">{plural(locale, match.policy.paymentMinutes, t.payWindow)}</p>
          )}
          <p className="-mt-3 text-sm text-muted md:hidden">{common.confirm.explain}</p>
          {/* On a phone the button with the total is always in reach, and what goes over it from `md` up is said above. */}
          <ActionBar className="max-md:[&_section]:gap-2 max-md:[&_section>div:has(>h2)]:hidden">
            <ConfirmPanel
              // Another basket is another payment: what was said about the last one does not count for it.
              key={changes}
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
          </ActionBar>
        </div>
      </div>
    </Page>
  );
}

/**
 * Stands above the new summary and takes the focus: the button that was pressed no longer has
 * the amount on it that the visitor agreed to.
 */
function ChangedBasket({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      tabIndex={-1}
      // On phones the header and the time left stay on top of the page.
      className="rounded-card max-lg:scroll-mt-[calc(var(--mq-header-h)+4.5rem)] max-lg:scroll-mb-24"
    >
      <Notice tone="warn" title={title}>
        {children}
      </Notice>
    </div>
  );
}

function ContactLines({ name, phone }: { name: string; phone: string }) {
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
