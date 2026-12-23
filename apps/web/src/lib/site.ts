import "server-only";
import { parseEnv } from "./env";

/** The validated environment. Server only: operator details reach the page as rendered text. */
export const site = parseEnv({
  ...process.env,
  // Named in full so that the build writes their values in: a running server may not have them.
  NEXT_PUBLIC_API_MODE: process.env.NEXT_PUBLIC_API_MODE,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

export const siteUrl = new URL(site.NEXT_PUBLIC_SITE_URL);
