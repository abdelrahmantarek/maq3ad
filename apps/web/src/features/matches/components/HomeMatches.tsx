import Link from "next/link";
import { Section } from "@/components/ui/page";
import { getDictionary, type Locale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { readSeason } from "../server/season";
import { NextMatches } from "./NextMatches";

/** Home page slot: the next match with its countdown, then the ones after it. */
export default async function HomeMatches({ locale }: { locale: Locale }) {
  const [{ matches: t }, season] = await Promise.all([getDictionary(locale), readSeason()]);
  return (
    <Section
      id="matches"
      title={t.home.title}
      reveal
      action={
        <Link className="link" href={localePath(locale, "/matches")}>
          {t.home.all}
        </Link>
      }
    >
      <MessagesProvider locale={locale} messages={{ matches: t }}>
        <NextMatches season={season} />
      </MessagesProvider>
    </Section>
  );
}
