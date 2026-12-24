import Link from "next/link";
import { ArrowEndIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/page";
import { getDictionary, type Locale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { chooseFeatured } from "../domain/filters";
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
      intro={t.home.intro}
      reveal
      action={
        <Link className="link inline-flex min-h-11 items-center gap-1.5 text-sm" href={localePath(locale, "/pitches")}>
          {t.home.all}
          <ArrowEndIcon className="size-4" />
        </Link>
      }
    >
      {pitches ? (
        <FeaturedPitches pitches={chooseFeatured(pitches, shown)} locale={locale} t={t} />
      ) : (
        <MessagesProvider locale={locale} messages={{ pitches: t }}>
          <LateFeatured count={shown} />
        </MessagesProvider>
      )}
    </Section>
  );
}
