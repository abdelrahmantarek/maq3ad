"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { GlobeIcon } from "@/components/ui/icons";
import type { Locale } from "@/i18n/config";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath, swapLocale } from "@/lib/routes";

/**
 * Opens the same page, filters included, in the other language, and remembers the choice. The
 * filters and the cookie are the work of lib/language-script.ts, which the header carries. Its
 * look is the place's: the header, the account menu, the footer.
 */
export function LanguageSwitch({ className }: { className: string }) {
  const to: Locale = useLocale() === "ar" ? "en" : "ar";
  return (
    <Suspense fallback={<SwitchLink to={to} href={localePath(to)} className={className} />}>
      <CurrentSwitch to={to} className={className} />
    </Suspense>
  );
}

function CurrentSwitch({ to, className }: { to: Locale; className: string }) {
  return <SwitchLink to={to} href={swapLocale(usePathname(), to)} className={className} />;
}

function SwitchLink({ to, href, className }: { to: Locale; href: string; className: string }) {
  const t = useMessages("common").nav;
  return (
    // A full page load on purpose: language, direction and fonts change together.
    <a
      href={href}
      hrefLang={to}
      title={t.languageHint}
      data-language=""
      className={className}
    >
      <GlobeIcon />
      <span lang={to}>{t.language}</span>
      <span className="sr-only"> ({t.languageHint})</span>
    </a>
  );
}
