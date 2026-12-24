"use client";

import { DeadEnd } from "@/components/shell/dead-end";
import { Button, LinkButton } from "@/components/ui/button";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";

/** A page that failed to render, inside the site's own header and footer. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useMessages("common");
  const locale = useLocale();
  return (
    <DeadEnd alert title={t.errors.crashTitle} text={t.errors.crashText}>
      <Button onClick={retry}>{t.actions.retry}</Button>
      <LinkButton href={localePath(locale)} variant="secondary">
        {t.errors.notFoundAction}
      </LinkButton>
    </DeadEnd>
  );
}
