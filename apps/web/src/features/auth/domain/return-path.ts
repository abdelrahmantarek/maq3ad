import { isLocale } from "@/i18n/config";

/** Pages that only make sense before signing in: never a place to return to. */
const authPages = new Set(["login", "register", "forgot-password", "reset-password", "verify-email"]);

/**
 * Where to go after signing in. Only a path of this site is accepted (no scheme, host,
 * protocol-relative or backslash tricks), so a crafted link cannot send people elsewhere.
 * The result always starts with a language segment; anything else gives the fallback.
 */
export function safeReturnPath(value: string | null | undefined, fallback: string): string {
  if (!value || value.length > 512 || !value.startsWith("/")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, "https://site.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "https://site.invalid" || url.pathname.startsWith("//")) return fallback;
  const [, locale = "", first = ""] = url.pathname.split("/");
  if (!isLocale(locale) || authPages.has(first)) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Link to an auth page that remembers where the visitor was. */
export function withReturnPath(authPath: string, current: string | null): string {
  if (!current) return authPath;
  const safe = safeReturnPath(current, "");
  return safe ? `${authPath}?next=${encodeURIComponent(safe)}` : authPath;
}

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The ids of an e-mailed link. They are written after "#", which browsers keep out of
 * requests, logs and the Referer header; a plain query string is understood as well.
 * A link that was cut short on its way is no link: asking the server would only earn
 * "check the fields" on a page without any.
 */
export function readLinkSecret(location: { hash: string; search: string }): { userId: string; token: string } | null {
  for (const source of [location.hash.replace(/^#/, ""), location.search.replace(/^\?/, "")]) {
    const params = new URLSearchParams(source);
    const userId = params.get("userId");
    const token = params.get("token");
    if (userId && uuid.test(userId) && token) return { userId, token };
  }
  return null;
}
