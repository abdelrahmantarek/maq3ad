import { LinkButton } from "@/components/ui/button";
import { ArrowEndIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/page";
import { getDictionary, type Locale } from "@/i18n";
import { localePath } from "@/lib/routes";
import { chooseFeatured } from "../domain/filters";
import { loadPitches } from "../server";
import { PitchCard } from "./PitchCard";

/** The home page's pitches: one of each sport first, so the choice is clear at a glance. */
export default async function HomePitches({ locale }: { locale: Locale }) {
  const [pitches, dict] = await Promise.all([loadPitches(), getDictionary(locale)]);
  const t = dict.pitches;
  const featured = chooseFeatured(pitches, 3);
  if (featured.length === 0) return null;
  return (
    <Section
      title={t.home.title}
      intro={t.home.intro}
      action={
        <LinkButton
          href={localePath(locale, "/pitches")}
          variant="ghost"
          size="sm"
          className="flex-row-reverse"
          icon={<ArrowEndIcon className="size-4" />}
        >
          {t.home.all}
        </LinkButton>
      }
    >
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {featured.map((pitch) => (
          <li key={pitch.id} className="sm:max-lg:last:hidden">
            <PitchCard pitch={pitch} locale={locale} t={t} headingLevel={3} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
