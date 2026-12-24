"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CalendarIcon, CheckIcon, LockIcon, UserIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { SessionGate } from "@/features/auth/components/SessionGate";
import { withReturnPath } from "@/features/auth/domain/return-path";
import { CalendarFeed } from "@/features/schedule/components/CalendarFeed";
import { Fold } from "@/features/schedule/components/Fold";
import { PLACE_TIME_ZONE } from "@/features/schedule/domain/dates";
import { formatInstant } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession, type User } from "@/lib/session";
import { fill } from "@/lib/text";
import { DeleteAccount } from "./DeleteAccount";
import { DetailsForm } from "./DetailsForm";
import { EmailStatus } from "./EmailStatus";
import { ExportData } from "./ExportData";
import { MarketingConsent } from "./MarketingConsent";
import { PasswordForm } from "./PasswordForm";
import { Part, partList } from "./parts";
import { SignOut } from "./SignOut";

export function AccountView() {
  const [deleted, setDeleted] = useState(false);
  useLayoutEffect(() => () => setDeleted(false), []);

  if (deleted) return <Deleted />;
  return (
    <SessionGate loading={<AccountSkeleton />} none={<NothingStored />}>
      <Sections onDeleted={() => setDeleted(true)} />
    </SessionGate>
  );
}

/**
 * All that is left after deleting. The button for it is at the end of a long page: without a
 * move to the top the visitor would be looking at the footer, unsure whether it happened.
 */
function Deleted() {
  const locale = useLocale();
  const t = useMessages("account").remove;
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const title = message.current?.querySelector<HTMLElement>("h2");
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  return (
    <div ref={message} role="status">
      <EmptyState
        icon={<CheckIcon />}
        title={t.doneTitle}
        action={<LinkButton href={localePath(locale)}>{t.home}</LinkButton>}
      >
        {t.doneBody}
      </EmptyState>
    </div>
  );
}

function AccountSkeleton() {
  const t = useMessages("common").ui;
  return (
    <LoadingRegion label={t.loading} className="grid gap-3 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10">
      <Skeleton className="h-80 rounded-card max-md:hidden" />
      <div className="grid gap-3 md:gap-5">
        <Skeleton className="h-34 rounded-card md:h-40" />
        <Skeleton turn={1} className="h-80 rounded-card md:h-104" />
        <Skeleton turn={2} className="h-72 rounded-card max-md:hidden" />
      </div>
    </LoadingRegion>
  );
}

function NothingStored() {
  const locale = useLocale();
  const t = useMessages("account").none;
  const back = localePath(locale, "/account");
  return (
    <EmptyState
      icon={<UserIcon />}
      title={t.title}
      action={
        <>
          <LinkButton href={withReturnPath(localePath(locale, "/login"), back)}>{t.login}</LinkButton>
          <LinkButton variant="secondary" href={withReturnPath(localePath(locale, "/register"), back)}>
            {t.register}
          </LinkButton>
        </>
      }
    >
      {t.body}
    </EmptyState>
  );
}

function Sections({ onDeleted }: { onDeleted: () => void }) {
  const { user } = useSession();
  const locale = useLocale();
  const t = useMessages("account");
  const feed = useMessages("schedule").feed;
  if (!user) return null;
  const member = user.kind === "member";
  const links = [
    member && ["account-details", t.details.title],
    member && ["account-password", t.password.title],
    ["account-feed", feed.title],
    member && ["account-marketing", t.marketing.title],
    ["account-data", t.data.title],
    member && ["account-logout", t.logout.title],
    ["account-remove", member ? t.remove.title : t.remove.titleGuest],
  ].filter((link) => link !== false);
  return (
    <div className="arrive grid grid-cols-1 items-start gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label={t.parts} className="sticky top-[calc(var(--mq-header-h)+1.5rem)] max-md:hidden">
        <ul className="grid gap-0.5 rounded-card border border-line bg-surface p-2 shadow-raised">
          {links.map(([id, title]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-muted press hover:bg-accent-soft hover:text-green"
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="grid grid-cols-1 gap-3 md:gap-5">
        {member ? (
          <Identity user={user} />
        ) : (
          <Notice
            title={t.guest.title}
            action={
              <LinkButton
                size="sm"
                variant="secondary"
                href={withReturnPath(localePath(locale, "/register"), localePath(locale, "/account"))}
              >
                {t.none.register}
              </LinkButton>
            }
          >
            {t.guest.body}
          </Notice>
        )}
        <div className={partList}>
          {member ? (
            <>
              <Fold id="account-details" icon={<UserIcon />} title={t.details.title} openFromTablet>
                <DetailsForm user={user} />
              </Fold>
              <Fold id="account-password" icon={<LockIcon />} title={t.password.title} openFromTablet>
                <PasswordForm email={user.email ?? ""} />
              </Fold>
            </>
          ) : null}
          <Fold id="account-feed" icon={<CalendarIcon />} title={feed.title} openFromTablet>
            <CalendarFeed />
          </Fold>
          {member ? (
            <Part id="account-marketing" title={t.marketing.title}>
              <MarketingConsent user={user} />
            </Part>
          ) : null}
          <ExportData />
          {member ? <SignOut /> : null}
          <DeleteAccount member={member} onDeleted={onDeleted} />
        </div>
      </div>
    </div>
  );
}

/** Who this account belongs to, and whether its address is confirmed. */
function Identity({ user }: { user: User }) {
  const locale = useLocale();
  const t = useMessages("account");
  const name = user.name ?? user.email ?? "";
  return (
    <Card as="section" className="flex items-start gap-3 md:gap-5 md:p-6">
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-2xl font-bold text-green md:size-16"
      >
        {[...name][0]?.toLocaleUpperCase(locale)}
      </span>
      <div className="grid min-w-0 flex-1 gap-1 md:gap-1.5">
        <p className="text-xl font-bold break-words">{name}</p>
        <EmailStatus user={user} />
        <p className="text-sm text-muted">
          {fill(t.member, { date: formatInstant(user.createdAt, PLACE_TIME_ZONE, locale, "date") })}
        </p>
      </div>
    </Card>
  );
}
