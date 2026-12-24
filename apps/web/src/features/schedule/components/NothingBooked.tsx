"use client";

import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CalendarIcon, TicketIcon } from "@/components/ui/icons";
import { withReturnPath } from "@/features/auth/domain/return-path";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession } from "@/lib/session";

/** Nothing coming up: the two ways to change that, and the way in for people with an account. */
export function NothingBooked({ inCalendar = false }: { /** Under the calendar, which says it in its own words. */ inCalendar?: boolean }) {
  const locale = useLocale();
  const { bookings: t, calendar } = useMessages("schedule");
  const { user } = useSession();
  const words = inCalendar ? calendar.empty : t.empty;
  return (
    <div className="grid gap-3 md:gap-4">
      <EmptyState
        icon={inCalendar ? <CalendarIcon /> : <TicketIcon />}
        title={words.title}
        className={inCalendar ? "py-5 md:py-10" : undefined}
        action={
          <>
            <LinkButton href={localePath(locale, "/matches")}>{t.empty.matches}</LinkButton>
            <LinkButton variant="secondary" href={localePath(locale, "/pitches")}>
              {t.empty.pitches}
            </LinkButton>
          </>
        }
      >
        {words.body}
      </EmptyState>
      {user?.kind === "member" ? null : (
        <p className="text-center text-sm text-muted">
          {t.signedOut}{" "}
          <Link
            className="link"
            href={withReturnPath(localePath(locale, "/login"), localePath(locale, inCalendar ? "/calendar" : "/bookings"))}
          >
            {t.signedOutLink}
          </Link>
        </p>
      )}
    </div>
  );
}
