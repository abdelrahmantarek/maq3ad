import { getDictionary, type Locale } from "@/i18n";
import { HomeNextUpCard } from "./HomeNextUpCard";

/** Slot on the home page: the countdown to the visitor's next booking. */
export default async function HomeNextUp({ locale }: { locale: Locale }) {
  const { schedule } = await getDictionary(locale);
  const { home, item, notice } = schedule;
  return <HomeNextUpCard t={{ home, item, notice }} />;
}
