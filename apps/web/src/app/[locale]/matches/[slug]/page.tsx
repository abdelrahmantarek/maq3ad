import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page } from "@/components/ui/page";
import { MatchSkeleton, MatchView } from "@/features/matches/components/MatchView";
import { matchName, matchSummary } from "@/features/matches/domain/names";
import { Plan } from "@/features/matches/server/Plan";
import { matchParams, readMatch } from "@/features/matches/server/season";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

type Props = PageProps<"/[locale]/matches/[slug]">;

export const generateStaticParams = matchParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const [{ matches: t }, match] = await Promise.all([getDictionary(locale), readMatch(slug)]);
  if (match === "missing") return { title: t.notFoundTitle, robots: { index: false } };
  return pageMetadata({
    locale,
    path: `/matches/${slug}`,
    title: match ? matchName(match.data, locale, t) : t.title,
    description: match ? matchSummary(match.data, locale, t) : t.intro,
  });
}

export default function MatchPage({ params }: Props) {
  return (
    <Page>
      <Suspense fallback={<MatchSkeleton />}>
        <Match params={params} />
      </Suspense>
    </Page>
  );
}

async function Match({ params }: { params: Props["params"] }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [{ matches: t }, match] = await Promise.all([getDictionary(locale), readMatch(slug)]);
  if (match === "missing") notFound();
  return (
    <MessagesProvider locale={locale} messages={{ matches: t }}>
      <MatchView
        key={slug}
        slug={slug}
        snapshot={match}
        plan={match ? <Plan slug={slug} label={t.detail.plan} /> : null}
      />
    </MessagesProvider>
  );
}
