"use client";

import { LinkButton } from "@/components/ui/button";
import { Page } from "@/components/ui/page";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { EmptySeats } from "./empty-seats";

/** Reads its texts from the layout: not-found files receive no language of their own. */
export function NotFoundView() {
  const t = useMessages("common");
  const locale = useLocale();
  return (
    <Page className="grid content-center justify-items-center gap-4 text-center">
      <EmptySeats />
      <h1 className="text-3xl">{t.errors.notFoundTitle}</h1>
      <p className="max-w-prose text-muted">{t.errors.notFoundText}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        <LinkButton href={localePath(locale)}>{t.errors.notFoundAction}</LinkButton>
        <LinkButton href={localePath(locale, "/matches")} variant="secondary">
          {t.nav.matches}
        </LinkButton>
      </div>
    </Page>
  );
}
