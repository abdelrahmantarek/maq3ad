import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/ui/page";
import { MatchBrowser, MatchBrowserFallback } from "@/features/matches/components/MatchBrowser";
import { readSeason } from "@/features/matches/server/season";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/matches">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { matches: t } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/matches", title: t.title, description: t.intro });
}

export default async function MatchesPage({ params }: PageProps<"/[locale]/matches">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [{ matches: t }, season] = await Promise.all([getDictionary(locale), readSeason()]);
  return (
    <Page>
      <PageHeader title={t.heading} intro={t.intro} />
      <MessagesProvider locale={locale} messages={{ matches: t }}>
        <Suspense fallback={<MatchBrowserFallback season={season} />}>
          <MatchBrowser season={season} />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}
