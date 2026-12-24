"use client";

import { notFound } from "next/navigation";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api";
import { useLocale, useMessages } from "@/lib/messages";
import { pitchesApi } from "../api";
import { readAllPitches } from "../api/catalogue";
import { chooseFeatured } from "../domain/filters";
import { useLate } from "../hooks/use-late";
import { BookingArea } from "./BookingArea";
import { FeaturedPitches } from "./FeaturedPitches";
import { PitchHeader } from "./PitchHeader";
import { PitchInfo } from "./PitchInfo";
import { PitchList } from "./PitchList";

/*
 * The same three screens for a site that was built while the API was down: the page holds no
 * pitches yet, so the browser reads them. The next build of the page has them again.
 */

export function LatePitchList() {
  const { data, ...rest } = useLate(() => Promise.all([readAllPitches(), pitchesApi.listAreas()]));
  if (!data) return <Waiting {...rest} cards={6} />;
  return <PitchList pitches={data[0]} areas={data[1]} />;
}

export function LateFeatured({ count }: { count: number }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const { data, ...rest } = useLate(readAllPitches);
  if (!data) return <Waiting {...rest} cards={count} />;
  return <FeaturedPitches pitches={chooseFeatured(data, count)} locale={locale} t={t} />;
}

export function LatePitch({ slug }: { slug: string }) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const { data, ...rest } = useLate(() => pitchesApi.getPitch(slug));
  if (isApiError(rest.error, "not_found")) notFound();
  if (!data) return <Waiting {...rest} cards={1} />;
  return (
    <>
      <PitchHeader pitch={data} locale={locale} t={t} />
      <BookingArea pitch={data}>
        <PitchInfo pitch={data} locale={locale} t={t} />
      </BookingArea>
    </>
  );
}

type WaitingProps = { error: unknown; busy: boolean; reload: () => void; cards: number };

function Waiting({ error, busy, reload, cards }: WaitingProps) {
  const label = useMessages("common").ui.loading;
  if (error) return <ErrorState error={error} onRetry={reload} busy={busy} />;
  return (
    <LoadingRegion label={label} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
      {Array.from({ length: cards }, (_, index) => (
        <Skeleton key={index} className={`h-88 w-full rounded-card ${cards === 1 ? "sm:col-span-full" : ""}`} />
      ))}
    </LoadingRegion>
  );
}
