"use client";

import "@/styles/globals.css";
import { useSyncExternalStore } from "react";
import ar from "@/i18n/ar/common";
import en from "@/i18n/en/common";
import { buttonClass } from "@/components/ui/button";
import { alexandria } from "@/lib/fonts";

const texts = { ar, en };

/** Only when the layout itself fails: no providers are left, so it reads the address. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const locale = useSyncExternalStore(
    () => () => {},
    () => (window.location.pathname.startsWith("/en") ? "en" : "ar"),
    () => "ar" as const,
  );
  const t = texts[locale];
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className={alexandria.variable}>
      <head>
        <title>{t.errors.crashTitle}</title>
      </head>
      <body>
        <main className="shell grid flex-1 content-center justify-items-center gap-4 py-16 text-center">
          <h1 className="text-3xl">{t.errors.crashTitle}</h1>
          <p className="max-w-prose text-muted">{t.errors.crashText}</p>
          <button type="button" className={buttonClass("primary", "md")} onClick={retry}>
            {t.actions.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
