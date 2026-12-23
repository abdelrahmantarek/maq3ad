import "server-only";
import type { Metadata } from "next";
import { locales, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { localePath } from "./routes";

/**
 * Title, description, canonical, language links and share card of a page. Pages about
 * matches, pitches, accounts and bookings pass `index: false`: a made-up match must never
 * look like a real event in a search engine.
 */
export async function pageMetadata({
  locale,
  path,
  title,
  description,
  index = false,
}: {
  locale: Locale;
  /** Path without the locale: "/matches". */
  path: string;
  /** Without the site's name; it is added. Leave out on the home page. */
  title?: string;
  description?: string;
  index?: boolean;
}): Promise<Metadata> {
  const { common } = await getDictionary(locale);
  // The home page is the one people find in a search: its title says that this is a demo.
  const shareTitle = title
    ? `${title} | ${common.siteName}`
    : `${common.siteName}: ${common.tagline} (${common.demo.badge})`;
  const text = description ?? common.demo.strip;
  return {
    title: title ?? { absolute: shareTitle },
    description: text,
    alternates: {
      canonical: localePath(locale, path),
      languages: {
        ...Object.fromEntries(locales.map((l) => [l, localePath(l, path)])),
        "x-default": localePath("ar", path),
      },
    },
    robots: index ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: "website",
      siteName: common.siteName,
      title: shareTitle,
      description: text,
      url: localePath(locale, path),
      locale: locale === "ar" ? "ar_EG" : "en_GB",
      images: [{ url: `/og/${locale}.jpg`, width: 1200, height: 630, alt: common.tagline }],
    },
    twitter: { card: "summary_large_image" },
  };
}
