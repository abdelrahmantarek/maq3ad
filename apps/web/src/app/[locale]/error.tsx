"use client";

import { useEffect, useState } from "react";
import { DeadEnd } from "@/components/shell/dead-end";
import { Button, LinkButton } from "@/components/ui/button";
import { Page } from "@/components/ui/page";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useLocale, useMessages } from "@/lib/messages";
import { mayReload, reloadPage } from "@/lib/recover";
import { localePath } from "@/lib/routes";

/**
 * A page that failed to render, inside the site's own header and footer. The usual reason is a
 * tab that was open while a new release went out, so it first loads itself again, once.
 */
export default function ErrorPage() {
  const t = useMessages("common");
  const locale = useLocale();
  const [reloading] = useState(() => mayReload());

  useEffect(() => {
    if (reloading) reloadPage();
  }, [reloading]);

  if (reloading) {
    return (
      <Page>
        <LoadingRegion label={t.ui.loading} className="grid gap-4">
          <Skeleton className="h-48 w-full rounded-panel" />
          <Skeleton turn={1} className="h-72 w-full rounded-panel" />
        </LoadingRegion>
      </Page>
    );
  }
  return (
    <DeadEnd alert title={t.errors.crashTitle} text={t.errors.crashText}>
      <Button onClick={() => reloadPage()}>{t.actions.retry}</Button>
      <LinkButton href={localePath(locale)} variant="secondary">
        {t.errors.notFoundAction}
      </LinkButton>
    </DeadEnd>
  );
}
