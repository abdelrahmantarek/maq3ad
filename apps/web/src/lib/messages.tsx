"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Dictionary, Locale } from "@/i18n";

type Messages = Partial<Dictionary>;
type I18n = { locale: Locale; messages: Messages };

const I18nContext = createContext<I18n | null>(null);

/**
 * Hands dictionary namespaces to the client components below it. The root layout provides
 * `common`; a server component that renders client components of its feature wraps them:
 *
 *   const dict = await getDictionary(locale);
 *   <MessagesProvider locale={locale} messages={{ matches: dict.matches }}>…</MessagesProvider>
 *
 * Providers nest and add up. Only what is passed here travels to the browser.
 */
export function MessagesProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: ReactNode;
}) {
  const outer = useContext(I18nContext);
  const value = useMemo(
    () => ({ locale, messages: { ...outer?.messages, ...messages } }),
    [locale, messages, outer],
  );
  return <I18nContext value={value}>{children}</I18nContext>;
}

function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("Wrap this component in <MessagesProvider>.");
  return value;
}

export function useLocale(): Locale {
  return useI18n().locale;
}

/** The texts of one namespace: `const t = useMessages("matches")`. `common` is always there. */
export function useMessages<N extends keyof Dictionary>(namespace: N): Dictionary[N] {
  const messages = useI18n().messages[namespace];
  if (!messages) {
    throw new Error(`"${namespace}" texts are missing: pass them to a <MessagesProvider> above.`);
  }
  return messages as Dictionary[N];
}
