"use client";

import { useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SearchIcon } from "@/components/ui/icons";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import type { BookingState } from "../hooks/use-booking";

/** What stands in for a booking that is still loading, is not there, or did not load. */
export function BookingFallback({ state, label }: { state: BookingState; label: string }) {
  const locale = useLocale();
  const t = useMessages("pitches").checkout;
  const [retrying, setRetrying] = useState(false);

  if (state.problem === "missing") {
    return (
      <EmptyState
        icon={<SearchIcon />}
        title={t.missingTitle}
        action={<LinkButton href={localePath(locale, "/pitches")}>{t.browse}</LinkButton>}
      >
        {t.missingText}
      </EmptyState>
    );
  }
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

export function BookingSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion label={label} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-8">
      <Skeleton className="h-12 rounded-card md:col-span-2" />
      <Skeleton className="h-64 rounded-card md:order-last" />
      <Skeleton className="h-96 rounded-card" />
    </LoadingRegion>
  );
}
