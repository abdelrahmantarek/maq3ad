import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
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
        {/* Each slot reads its own data; a slow one never holds the page back. */}
        <Suspense>
          <HomeNextUp locale={locale} />
        </Suspense>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-14 md:gap-20">
          <Suspense>
            <HomeMatches locale={locale} />
          </Suspense>
          <Suspense>
            <HomePitches locale={locale} />
          </Suspense>
          <HowItWorks locale={locale} t={home.how} />
        </div>
      </div>
    </Page>
  );
}
