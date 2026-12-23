import { notFound } from "next/navigation";
import { getDictionary, isLocale } from "@/i18n";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = await getDictionary(locale);
  return (
    <main>
      <h1>{dict.common.siteName}</h1>
      <p>{dict.common.demoShort}</p>
    </main>
  );
}
