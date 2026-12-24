import { Section, SectionLink } from "@/components/ui/page";
import { getDictionary, type Locale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { loadPitches } from "../server";
import { FeaturedPitches } from "./FeaturedPitches";
import { LateFeatured } from "./LateCatalogue";

const shown = 3;

/** The home page's pitches: one of each sport first, so the choice is clear at a glance. */
export default async function HomePitches({ locale }: { locale: Locale }) {
  const [pitches, { pitches: t }] = await Promise.all([loadPitches(), getDictionary(locale)]);
  if (pitches?.length === 0) return null;
  return (
    <Section
      id="pitches"
      title={t.home.title}
      reveal
      action={
        <SectionLink href={localePath(locale, "/pitches")}>{t.home.all}</SectionLink>
      }
    >
      {pitches ? (
        <FeaturedPitches pitches={pitches} count={shown} locale={locale} t={t} />
      ) : (
        <MessagesProvider locale={locale} messages={{ pitches: t }}>
          <LateFeatured count={shown} />
        </MessagesProvider>
      )}
    </Section>
  );
}
