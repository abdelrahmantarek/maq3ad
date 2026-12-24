"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CheckIcon, UserIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { SessionGate } from "@/features/auth/components/SessionGate";
import { withReturnPath } from "@/features/auth/domain/return-path";
import { CalendarFeed } from "@/features/schedule/components/CalendarFeed";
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
    <LoadingRegion label={t.loading} className="grid gap-5 lg:grid-cols-2">
      <Skeleton className="h-80 rounded-card" />
      <Skeleton turn={1} className="h-80 rounded-card" />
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

/** A part of the account under its own heading. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card as="section" className="grid grid-cols-1 content-start gap-4 md:p-6">
      <h2 className="text-xl">{title}</h2>
      {children}
    </Card>
  );
}

function Sections({ onDeleted }: { onDeleted: () => void }) {
  const { user } = useSession();
  const locale = useLocale();
  const t = useMessages("account");
  const feed = useMessages("schedule").feed;
  if (!user) return null;
  const member = user.kind === "member";
  return (
    <div className="arrive grid grid-cols-1 content-start gap-5">
      {member ? <MemberLine user={user} /> : null}
      {member ? null : (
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
      {/* Two independent columns, so a short panel leaves no hole beside a tall one. */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className="grid grid-cols-1 content-start gap-5">
          {member ? (
            <>
              <Panel title={t.details.title}>
                <DetailsForm user={user} />
              </Panel>
              <Panel title={t.email.title}>
                <EmailStatus user={user} />
              </Panel>
              <Panel title={t.password.title}>
                <PasswordForm email={user.email ?? ""} />
              </Panel>
            </>
          ) : (
            <Panel title={feed.title}>
              <CalendarFeed />
            </Panel>
          )}
        </div>
        <div className="grid grid-cols-1 content-start gap-5">
          {member ? (
            <>
              <Panel title={t.marketing.title}>
                <MarketingConsent user={user} />
              </Panel>
              <Panel title={feed.title}>
                <CalendarFeed />
              </Panel>
            </>
          ) : null}
          <Panel title={t.data.title}>
            <ExportData />
          </Panel>
          {member ? (
            <Panel title={t.logout.title}>
              <SignOut />
            </Panel>
          ) : null}
          <Panel title={member ? t.remove.title : t.remove.titleGuest}>
            <DeleteAccount member={member} onDeleted={onDeleted} />
          </Panel>
        </div>
      </div>
    </div>
  );
}

function MemberLine({ user }: { user: User }) {
  const locale = useLocale();
  const t = useMessages("account");
  return (
    <p className="text-sm text-muted">
      <span className="font-bold text-text">{user.name}</span>
      {" · "}
      {fill(t.member, { date: formatInstant(user.createdAt, PLACE_TIME_ZONE, locale, "date") })}
    </p>
  );
}
