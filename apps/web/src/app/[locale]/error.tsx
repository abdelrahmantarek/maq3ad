"use client";

import { EmptySeats } from "@/components/shell/empty-seats";
import { Button, LinkButton } from "@/components/ui/button";
import { Page } from "@/components/ui/page";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";

/** A page that failed to render, inside the site's own header and footer. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useMessages("common");
  const locale = useLocale();
  return (
    <Page className="grid content-center justify-items-center gap-4 text-center">
      <EmptySeats missing={false} />
      <div role="alert" className="grid justify-items-center gap-4">
        <h1 className="text-3xl">{t.errors.crashTitle}</h1>
        <p className="max-w-prose text-muted">{t.errors.crashText}</p>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        <Button onClick={retry}>{t.actions.retry}</Button>
        <LinkButton href={localePath(locale)} variant="secondary">
          {t.errors.notFoundAction}
        </LinkButton>
      </div>
    </Page>
  );
}
