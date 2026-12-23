/** First path segments that search engines must not list (docs/web-ui.md, "Search engines"). */
export const privatePaths = [
  "matches",
  "pitches",
  "checkout",
  "bookings",
  "calendar",
  "account",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify-email",
  "ui-kit",
] as const;

/**
 * The content security policy is fixed rather than per request: a nonce would force every
 * page to be rendered for every visit, while pages here are prerendered. Next's inline data
 * scripts therefore need 'unsafe-inline'; everything else is closed: no other origin at all,
 * no inline event handlers, no plugins, no frames, no foreign form targets.
 */
export function contentSecurityPolicy({ https, development }: { https: boolean; development: boolean }): string {
  const policy: Record<string, string> = {
    "default-src": "'self'",
    // The development overlay evaluates code; the built site never does.
    "script-src": development ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'",
    "script-src-attr": "'none'",
    "style-src": "'self' 'unsafe-inline'",
    "img-src": "'self' data: blob:",
    "font-src": "'self'",
    "connect-src": development ? "'self' ws:" : "'self'",
    "worker-src": "'self' blob:",
    "manifest-src": "'self'",
    "frame-src": "'none'",
    "object-src": "'none'",
    "base-uri": "'none'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  };
  const parts = Object.entries(policy).map(([name, value]) => `${name} ${value}`);
  if (https) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(options: { https: boolean; development: boolean }): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
    ...(options.https
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
      : []),
  ];
}
