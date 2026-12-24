import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, locales, type Locale } from "@/i18n/config";
import { isMissingPage } from "@/lib/known-pages";
import { localeCookie } from "@/lib/routes";

/** The language chosen in the header wins, then the browser's, then Arabic. */
function preferredLocale(request: NextRequest): Locale {
  const chosen = request.cookies.get(localeCookie)?.value;
  if (chosen && isLocale(chosen)) return chosen;
  const header = request.headers.get("accept-language") ?? "";
  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase() ?? "";
    const match = locales.find((locale) => tag === locale || tag.startsWith(`${locale}-`));
    if (match) return match;
  }
  return defaultLocale;
}

/** Every page lives under /ar or /en; anything else is sent to the visitor's language. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasLocale = locales.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (hasLocale) {
    if (!(await isMissingPage(pathname))) return;
    // Any address without a page of its own: [...unknown] answers it with the site's 404.
    const missing = request.nextUrl.clone();
    missing.pathname = `/${pathname.split("/")[1]}/missing`;
    return NextResponse.rewrite(missing);
  }
  const url = request.nextUrl.clone();
  url.pathname = `/${preferredLocale(request)}${pathname === "/" ? "" : pathname}`;
  const response = NextResponse.redirect(url);
  // The answer depends on the visitor: a shared cache must not hand it to someone else.
  response.headers.set("Vary", "Accept-Language, Cookie");
  return response;
}

export const config = {
  // Pages only: the API, messages from it (/internal), Next's own files and files with an
  // extension are left alone.
  matcher: ["/((?!api|internal/|_next|.*\\..*).*)"],
};
