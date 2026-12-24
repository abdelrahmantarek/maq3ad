import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Page } from "@/components/ui/page";
import HomeMatches from "@/features/matches/components/HomeMatches";
import HomePitches from "@/features/pitches/components/HomePitches";
import { readNextMatch } from "@/features/matches/server/season";
import HomeNextUp from "@/features/schedule/components/HomeNextUp";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return pageMetadata({ locale, path: "/", index: true });
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [{ home }, next] = await Promise.all([getDictionary(locale), readNextMatch()]);
  return (
    <Page width="bleed">
      <div className="shell grid grid-cols-[minmax(0,1fr)] gap-5.5 pt-2 pb-8 md:gap-14 md:pt-8 md:pb-20">
        <Hero locale={locale} t={home.hero} competition={next?.competition.name[locale] ?? null} />
        {/* Ready with the page: behind a <Suspense> a large slot arrives late and pushes the rest down. */}
        <HomeNextUp locale={locale} />
        <HomeMatches locale={locale} />
        <HomePitches locale={locale} />
        <HowItWorks locale={locale} t={home.how} />
      </div>
    </Page>
  );
}
