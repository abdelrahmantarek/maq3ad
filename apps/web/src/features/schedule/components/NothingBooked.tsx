"use client";

import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BookingsIcon, PitchIcon, TicketIcon } from "@/components/ui/icons";
import { withReturnPath } from "@/features/auth/domain/return-path";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession } from "@/lib/session";

/** Nothing coming up: the two ways to change that, and the way in for people with an account. */
export function NothingBooked({ page }: { page: "/bookings" | "/calendar" }) {
  const locale = useLocale();
  const t = useMessages("schedule").bookings;
  const { user } = useSession();
  return (
    <div className="grid gap-4">
      <EmptyState
        icon={<BookingsIcon />}
        title={t.empty.title}
        action={
          <>
            <LinkButton icon={<TicketIcon />} href={localePath(locale, "/matches")}>
              {t.empty.matches}
            </LinkButton>
            <LinkButton variant="secondary" icon={<PitchIcon />} href={localePath(locale, "/pitches")}>
              {t.empty.pitches}
            </LinkButton>
          </>
        }
      >
        {t.empty.body}
      </EmptyState>
      {user?.kind === "member" ? null : (
        <p className="text-center text-sm text-muted">
          {t.signedOut}{" "}
          <Link className="link" href={withReturnPath(localePath(locale, "/login"), localePath(locale, page))}>
            {t.signedOutLink}
          </Link>
        </p>
      )}
    </div>
  );
}
