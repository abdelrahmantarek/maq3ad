"use client";

import { LinkButton } from "@/components/ui/button";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { DeadEnd } from "./dead-end";

/** Reads its texts from the layout: not-found files receive no language of their own. */
export function NotFoundView() {
  const t = useMessages("common");
  const locale = useLocale();
  return (
    <DeadEnd missing title={t.errors.notFoundTitle} text={t.errors.notFoundText}>
      <LinkButton href={localePath(locale)}>{t.errors.notFoundAction}</LinkButton>
      <LinkButton href={localePath(locale, "/matches")} variant="secondary">
        {t.nav.matches}
      </LinkButton>
    </DeadEnd>
  );
}
