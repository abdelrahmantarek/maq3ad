import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/ui/page";
import { LatePitchList } from "@/features/pitches/components/LateCatalogue";
import { PitchList } from "@/features/pitches/components/PitchList";
import { UrlSearchSync } from "@/features/pitches/hooks/use-url-search";
import { loadAreas, loadPitches } from "@/features/pitches/server";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/pitches">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { list } = (await getDictionary(locale)).pitches;
  return pageMetadata({
    locale,
    path: "/pitches",
    title: list.metaTitle,
    description: list.metaDescription,
  });
}

export default async function PitchesPage({ params }: PageProps<"/[locale]/pitches">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [dict, pitches, areas] = await Promise.all([getDictionary(locale), loadPitches(), loadAreas()]);
  return (
    <Page>
      <PageHeader title={dict.pitches.list.title} intro={dict.pitches.list.intro} />
      <MessagesProvider locale={locale} messages={{ pitches: dict.pitches }}>
        <Suspense fallback={null}>
          <UrlSearchSync />
        </Suspense>
        {pitches && areas ? <PitchList pitches={pitches} areas={areas} /> : <LatePitchList />}
      </MessagesProvider>
    </Page>
  );
}
