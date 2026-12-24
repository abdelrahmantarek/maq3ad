"use client";

import "@/styles/globals.css";
import { useSyncExternalStore } from "react";
import ar from "@/i18n/ar/common";
import en from "@/i18n/en/common";
import { DeadEndTicket } from "@/components/shell/dead-end";
import { buttonClass } from "@/components/ui/button";
import { fontVariables } from "@/lib/fonts";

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
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className={fontVariables}>
      <head>
        <title>{t.errors.crashTitle}</title>
      </head>
      <body>
        <main className="shell grid flex-1 grid-cols-1 content-center justify-items-center py-16">
          <DeadEndTicket title={t.errors.crashTitle} text={t.errors.crashText}>
            <button type="button" className={buttonClass("primary", "md")} onClick={retry}>
              {t.actions.retry}
            </button>
          </DeadEndTicket>
        </main>
      </body>
    </html>
  );
}
