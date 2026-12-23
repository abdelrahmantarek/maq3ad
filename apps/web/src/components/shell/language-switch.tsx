"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import type { Locale } from "@/i18n/config";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath, swapLocale } from "@/lib/routes";

/**
 * Opens the same page, filters included, in the other language, and remembers the choice. The
 * filters and the cookie are the work of lib/language-script.ts, which the header carries.
 */
export function LanguageSwitch() {
  const to: Locale = useLocale() === "ar" ? "en" : "ar";
  return (
    <Suspense fallback={<SwitchLink to={to} href={localePath(to)} />}>
      <CurrentSwitch to={to} />
    </Suspense>
  );
}

function CurrentSwitch({ to }: { to: Locale }) {
  return <SwitchLink to={to} href={swapLocale(usePathname(), to)} />;
}

function SwitchLink({ to, href }: { to: Locale; href: string }) {
  const t = useMessages("common").nav;
  return (
    // A full page load on purpose: language, direction and fonts change together.
    <a
      href={href}
      hrefLang={to}
      title={t.languageHint}
      data-language=""
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control px-1.5 text-sm @min-[22rem]:px-2.5 font-bold text-muted transition-colors hover:bg-surface-2 hover:text-text"
    >
      <span lang={to} aria-hidden="true" className="@min-[22rem]:max-md:hidden md:@min-[44rem]:hidden">
        {t.languageShort}
      </span>
      <span lang={to} className="@max-[22rem]:sr-only md:@max-[44rem]:sr-only">
        {t.language}
      </span>
      <span className="sr-only"> ({t.languageHint})</span>
    </a>
  );
}
