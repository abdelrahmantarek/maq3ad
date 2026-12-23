import { notFound } from "next/navigation";
import { LinkButton } from "@/components/ui/button";
import { Page } from "@/components/ui/page";
import HomeMatches from "@/features/matches/components/HomeMatches";
import HomePitches from "@/features/pitches/components/HomePitches";
import HomeNextUp from "@/features/schedule/components/HomeNextUp";
import { getDictionary, isLocale } from "@/i18n";
import { localePath } from "@/lib/routes";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { common: t } = await getDictionary(locale);
  return (
    <Page>
      <h1 className="text-4xl">{t.tagline}</h1>
      <div className="mt-6 mb-12 flex flex-wrap gap-3">
        <LinkButton size="lg" href={localePath(locale, "/matches")}>
          {t.nav.matches}
        </LinkButton>
        <LinkButton size="lg" variant="secondary" href={localePath(locale, "/pitches")}>
          {t.nav.pitches}
        </LinkButton>
      </div>
      <HomeNextUp locale={locale} />
      <HomeMatches locale={locale} />
      <HomePitches locale={locale} />
    </Page>
  );
}
