import type { MetadataRoute } from "next";
import { site, siteUrl } from "@/lib/site";

/**
 * Pages about matches, pitches and accounts are not blocked here: a crawler has to open them
 * to see that they are marked `noindex`. A local or test copy is closed altogether.
 */
export default function robots(): MetadataRoute.Robots {
  if (!site.isPublic) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: new URL("/sitemap.xml", siteUrl).href,
  };
}
