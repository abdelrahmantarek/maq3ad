import { getDictionary, type Locale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { readSeason } from "../server/season";
import { NextMatches } from "./NextMatches";

/** Home page slot: the next match with its countdown, then the ones after it. */
export default async function HomeMatches({ locale }: { locale: Locale }) {
  const [{ matches: t }, season] = await Promise.all([getDictionary(locale), readSeason()]);
  return (
    <MessagesProvider locale={locale} messages={{ matches: t }}>
      <NextMatches season={season} />
    </MessagesProvider>
  );
}
