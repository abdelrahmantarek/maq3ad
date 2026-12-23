import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page } from "@/components/ui/page";
import { MatchSkeleton, MatchView } from "@/features/matches/components/MatchView";
import { StadiumPlan } from "@/features/matches/components/StadiumPlan";
import { matchName, roundName } from "@/features/matches/domain/names";
import { matchParams, readMatch, readPlan } from "@/features/matches/server/season";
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
    description: match ? roundName(match.data, locale, t) : t.intro,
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

/** Drawn once a day. The page is complete without it, so a failure only leaves it out. */
async function Plan({ slug, label }: { slug: string; label: string }) {
  const stadium = await readPlan(slug);
  return stadium ? <StadiumPlan {...stadium} label={label} /> : null;
}
