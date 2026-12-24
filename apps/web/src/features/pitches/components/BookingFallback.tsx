"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SearchIcon } from "@/components/ui/icons";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { withReturnPath } from "@/features/auth/domain/return-path";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import type { BookingState } from "../hooks/use-booking";

/** What stands in for a booking that is still loading, is not there, or did not load. */
export function BookingFallback({ state, label }: { state: BookingState; label: string }) {
  const [retrying, setRetrying] = useState(false);

  if (state.problem === "missing") return <MissingBooking />;
  if (state.problem === "failed") {
    return (
      <ErrorState
        error={state.error}
        busy={retrying}
        onRetry={async () => {
          setRetrying(true);
          await state.reload();
          setRetrying(false);
        }}
      />
    );
  }
  return <BookingSkeleton label={label} />;
}

/** A link from a calendar or an e-mail also ends here once its owner has signed out. */
function MissingBooking() {
  const locale = useLocale();
  const t = useMessages("pitches").checkout;
  const { user } = useSession();
  const here = usePathname();
  return (
    <div className="grid gap-4">
      <EmptyState
        icon={<SearchIcon />}
        title={t.missingTitle}
        action={<LinkButton href={localePath(locale, "/pitches")}>{t.browse}</LinkButton>}
      >
        {t.missingText}
      </EmptyState>
      {user?.kind === "member" ? null : (
        <p className="text-center text-sm text-muted">
          {t.missingSignedOut}{" "}
          <Link className="link" href={withReturnPath(localePath(locale, "/login"), here)}>
            {t.missingSignIn}
          </Link>
        </p>
      )}
    </div>
  );
}

export function BookingSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion label={label} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-8">
      <Skeleton className="h-12 rounded-card md:col-span-2" />
      <Skeleton className="h-64 rounded-card md:order-last" />
      <Skeleton className="h-96 rounded-card" />
    </LoadingRegion>
  );
}
