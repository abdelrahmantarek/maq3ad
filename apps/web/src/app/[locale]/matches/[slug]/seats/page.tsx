import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { matchName } from "@/features/matches/domain/names";
import { Plan } from "@/features/matches/server/Plan";
import { matchParams, readMatch } from "@/features/matches/server/season";
import { SeatsFallback, SeatsScreen } from "@/features/tickets/components/SeatsScreen";
import { StageIntro } from "@/features/tickets/components/StageIntro";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";
import { fill } from "@/lib/text";

type Props = PageProps<"/[locale]/matches/[slug]/seats">;

export const generateStaticParams = matchParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const [{ matches, tickets: t }, match] = await Promise.all([getDictionary(locale), readMatch(slug)]);
  if (match === "missing") return { title: matches.notFoundTitle, robots: { index: false } };
  return pageMetadata({
    locale,
    path: `/matches/${slug}/seats`,
    title: match ? fill(t.seats.titleFor, { match: matchName(match.data, locale, matches) }) : t.seats.title,
  });
}

export default function SeatsPage({ params }: Props) {
  return (
    <Suspense fallback={<SeatsFallback />}>
      <Seats params={params} />
    </Suspense>
  );
}

async function Seats({ params }: { params: Props["params"] }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [{ matches, tickets }, match] = await Promise.all([getDictionary(locale), readMatch(slug)]);
  if (match === "missing") notFound();
  const intro = match ? (
    <StageIntro match={match.data} plan={<Plan slug={slug} label={matches.detail.plan} />} />
  ) : null;
  return (
    <MessagesProvider locale={locale} messages={{ matches, tickets }}>
      <Suspense fallback={<SeatsFallback intro={intro} />}>
        <SeatsScreen key={slug} slug={slug} snapshot={match} intro={intro} />
      </Suspense>
    </MessagesProvider>
  );
}
