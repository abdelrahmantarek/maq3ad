import type { MetadataRoute } from "next";
import { locales } from "@/i18n/config";
import { LEGAL_UPDATED } from "@/lib/legal";
import { localePath } from "@/lib/routes";
import { siteUrl } from "@/lib/site";

const legalPaths = ["/terms", "/privacy", "/cancellation", "/cookies", "/contact"];

/** The home page and the legal pages, in both languages. Nothing made up is listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string) => new URL(path, siteUrl).href;
  return ["/", ...legalPaths].flatMap((path) =>
    locales.map((locale) => ({
      url: url(localePath(locale, path)),
      ...(path === "/" ? {} : { lastModified: LEGAL_UPDATED }),
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, url(localePath(l, path))])) },
    })),
  );
}
