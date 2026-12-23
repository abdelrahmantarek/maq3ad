import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Page } from "@/components/ui/page";
import HomeMatches from "@/features/matches/components/HomeMatches";
import HomePitches from "@/features/pitches/components/HomePitches";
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
  const { common, home } = await getDictionary(locale);
  return (
    <Page width="bleed">
      <Hero locale={locale} title={common.tagline} t={home.hero} />
      <div className="shell pt-6 pb-16 md:pt-10 md:pb-24">
        {/* Ready with the page: behind a <Suspense> a large slot arrives late and pushes the rest down. */}
        <HomeNextUp locale={locale} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-14 md:gap-20">
          <HomeMatches locale={locale} />
          <HomePitches locale={locale} />
          <HowItWorks locale={locale} t={home.how} />
        </div>
      </div>
    </Page>
  );
}
