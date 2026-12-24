"use client";

import { SeatSession, type StadiumLayout } from "@maq3ad/seatmap/core";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, use, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { SeatIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Page, PageHeader } from "@/components/ui/page";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { matchesApi, type MatchDetail } from "@/features/matches/api";
import { BackLink } from "@/features/matches/components/BackLink";
import { matchName } from "@/features/matches/domain/names";
import { statusAt } from "@/features/matches/domain/sale";
import { useLatest, type Snapshot } from "@/features/matches/use-latest";
import { serverNow, useNow } from "@/lib/clock";
import { useLocale, useMessages } from "@/lib/messages";
import { cx } from "@/lib/cx";
import { localePath } from "@/lib/routes";
import { fill } from "@/lib/text";
import { ticketErrorText } from "../domain/errors";
import { seatSource, stadiumLayout } from "../seat-source";
import { SeatList } from "./SeatList";

const loadStage = () => import("./Stage");
const Stage = dynamic(loadStage, { ssr: false, loading: () => <StageLoading /> });

type View = "3d" | "list";
/** Why the stadium cannot be drawn on this device or connection. */
type Broken = "webgl" | "download" | "layout";

/** What to show where the stadium will be: `loading` of a dynamic component takes no props. */
const Intro = createContext<ReactNode>(null);

type Props = { slug: string; snapshot: Snapshot<MatchDetail> | null; intro: ReactNode };

/** `?view=list` opens the list; anything else opens the stadium. */
export function SeatsScreen({ intro, ...props }: Props) {
  const view: View = useSearchParams().get("view") === "list" ? "list" : "3d";
  return (
    <Intro value={intro}>
      <Screen {...props} view={view} />
    </Intro>
  );
}

/** The stage before the address is read, and without `intro` before the match is known. */
export function SeatsFallback({ intro = null }: { intro?: ReactNode }) {
  return (
    <Page width="bleed" immersive>
      <StageFrame>
        <Intro value={intro}>
          <StageLoading />
        </Intro>
      </StageFrame>
    </Page>
  );
}

/** On a phone, held either way, the view from a seat has the header's place too. */
const fullView = cx(
  "max-md:has-[[data-mode=seat]]:fixed max-md:has-[[data-mode=seat]]:inset-0 max-md:has-[[data-mode=seat]]:z-50 max-md:has-[[data-mode=seat]]:h-dvh",
  "short:has-[[data-mode=seat]]:fixed short:has-[[data-mode=seat]]:inset-0 short:has-[[data-mode=seat]]:z-50 short:has-[[data-mode=seat]]:h-dvh",
);

/** All of the screen below the header, and above its backdrop, which on a low screen lies over the whole page. */
function StageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className={cx("relative h-[calc(100dvh-var(--mq-header-h))] min-h-72 overflow-hidden short:z-40", fullView)}>
      {children}
    </div>
  );
}

function StageLoading() {
  const intro = use(Intro);
  if (!intro) return <Loading />;
  return <div className="absolute inset-0 flex justify-center text-muted">{intro}</div>;
}

function Loading() {
  const t = useMessages("common").ui;
  return (
    <div role="status" className="absolute inset-0 grid place-content-center justify-items-center gap-4 text-muted">
      <Spinner className="size-8 text-accent-text" />
      <span className="sr-only">{t.loading}</span>
    </div>
  );
}

/** The list's own shape: the categories, the block and the row, and the basket beside them. */
function SeatListSkeleton() {
  const t = useMessages("common").ui;
  return (
    <LoadingRegion label={t.loading} className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start">
      <div className="grid gap-6">
        <div className="grid gap-2">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} turn={n} className="h-17 rounded-control" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton turn={3} className="h-12 rounded-control" />
          <Skeleton turn={3} className="h-12 rounded-control" />
        </div>
      </div>
      <Skeleton turn={1} className="h-32 rounded-card" />
    </LoadingRegion>
  );
}

function Screen({ slug, snapshot, view }: Omit<Props, "intro"> & { view: View }) {
  const names = useMessages("matches");
  const messages = useMessages("tickets");
  const common = useMessages("common");
  const t = messages.seats;
  const locale = useLocale();
  const router = useRouter();
  const now = useNow();
  const { data: match, error, busy, reload } = useLatest(snapshot, () => matchesApi.getMatch(slug));
  const [world, setWorld] = useState<{ session: SeatSession; layout: StadiumLayout; ready: boolean } | null>(null);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [broken, setBroken] = useState<Broken | null>(null);

  const matchHref = localePath(locale, `/matches/${slug}`);
  const checkoutHref = localePath(locale, `/checkout/tickets/${slug}`);
  const matchId = match?.id;
  const stadium = match?.stadium.slug;
  const version = match?.layoutVersion;
  const limit = match?.policy.maxSeatsPerCustomer ?? 0;
  const status = match ? statusAt(match, now) : null;
  // Sold out is not closed: the visitor may hold the last seats, and others may come back.
  const open = status === "onSale" || status === "soldOut";
  const shown: View = broken ? "list" : view;

  // Everything the stadium needs is asked for at once rather than one after the other.
  useEffect(() => {
    if (shown !== "3d") return;
    void loadStage().then(
      (stage) => stage.preloadStadium(),
      () => undefined,
    );
  }, [shown]);

  const word = useEffectEvent((reason: unknown) => ticketErrorText(reason, messages.errors, common.errors));
  const expired = useEffectEvent(() => toast({ message: messages.list.expired, tone: "info", duration: 0 }));

  // One basket for both ways of choosing, for as long as the screen is open.
  useEffect(() => {
    if (!matchId || !stadium || !version || !open) return;
    let live = true;
    let session: SeatSession | null = null;
    stadiumLayout(stadium, version)
      .then(async (layout) => {
        if (!live) return;
        const source = seatSource(matchId, (reason) => word(reason));
        session = new SeatSession(layout.seatCount, source, { limit, now: serverNow });
        // The 3D view can be built while the seats are still on their way.
        setWorld({ session, layout, ready: false });
        await session.open();
        if (live) setWorld({ session, layout, ready: true });
      })
      .catch((reason: unknown) => {
        if (live) setFailure({ error: reason });
      });
    return () => {
      live = false;
      session?.close();
      setWorld(null);
      setFailure(null);
    };
  }, [matchId, stadium, version, limit, open, attempt]);

  // The stadium says so itself; the list has only the site's own messages.
  useEffect(() => {
    if (!world || shown !== "list") return;
    return world.session.subscribe((event) => {
      if (event.type === "expired") expired();
    });
  }, [world, shown]);

  const show = (next: View) => {
    window.history.replaceState(null, "", window.location.pathname + (next === "list" ? "?view=list" : ""));
  };

  const problem = error ? { error, retry: reload } : failure ? { error: failure.error, retry: () => setAttempt((n) => n + 1) } : null;
  const title = match ? fill(t.titleFor, { match: matchName(match, locale, names) }) : t.title;

  if (problem || (match && !open)) {
    return (
      <Page width="narrow">
        <PageHeader title={title} inBar back={<BackLink href={matchHref}>{t.backToMatch}</BackLink>} />
        {problem ? (
          <ErrorState title={t.failure.data} error={problem.error} onRetry={problem.retry} busy={busy} />
        ) : (
          <Notice
            title={t.closedTitle}
            action={
              <LinkButton href={matchHref} variant="secondary" size="sm">
                {t.backToMatch}
              </LinkButton>
            }
          >
            {status ? names.status[status] : null}
          </Notice>
        )}
      </Page>
    );
  }

  if (shown === "3d") {
    return (
      <Page width="bleed" immersive>
        <h1 className="sr-only">{title}</h1>
        <StageFrame>
          {match && world ? (
            <Stage
              match={match}
              layout={world.layout}
              session={world.session}
              onCheckout={() => router.push(checkoutHref, { transitionTypes: ["forward"] })}
              onExit={() => router.push(matchHref, { transitionTypes: ["back"] })}
              onList={() => show("list")}
              onFailure={(reason) => {
                // "data" is the session's own failure and is shown above.
                if (reason !== "data") setBroken(reason);
              }}
            />
          ) : (
            <StageLoading />
          )}
        </StageFrame>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={messages.list.title}
        inBar
        intro={match ? `${matchName(match, locale, names)}. ${messages.list.intro}` : messages.list.intro}
        back={<BackLink href={matchHref}>{t.backToMatch}</BackLink>}
        action={
          broken ? null : (
            <Button variant="secondary" icon={<SeatIcon />} onClick={() => show("3d")}>
              {t.as3d}
            </Button>
          )
        }
      />
      {broken ? (
        <Notice
          tone="warn"
          live
          className="mb-6"
          action={
            broken === "download" ? (
              <Button variant="secondary" size="sm" onClick={() => setBroken(null)}>
                {common.actions.retry}
              </Button>
            ) : null
          }
        >
          {t.failure[broken]}
        </Notice>
      ) : null}
      {match && world?.ready ? (
        <SeatList match={match} layout={world.layout} session={world.session} checkoutHref={checkoutHref} />
      ) : (
        <SeatListSkeleton />
      )}
    </Page>
  );
}
