import type { Metadata } from "next";
import { NotFoundView } from "@/components/shell/not-found-view";
import { getDictionary, isLocale } from "@/i18n";

/** The name in the browser's tab, unless the page that found nothing gives a closer one. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: (await getDictionary(locale)).common.errors.notFoundName };
}

/** Sent along with every page of the site, so it stays small. */
export default function NotFound() {
  return <NotFoundView />;
}
