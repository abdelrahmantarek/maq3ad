"use client";

import { usePathname } from "next/navigation";
import { LinkButton } from "@/components/ui/button";
import { UserIcon } from "@/components/ui/icons";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { withReturnPath } from "../domain/return-path";

/** A quiet invitation for guests who have something to lose with this browser. */
export function SaveWithAccount({ show = true }: { show?: boolean }) {
  const { user } = useSession();
  const locale = useLocale();
  const pathname = usePathname();
  const t = useMessages("auth").save;
  if (!show || user?.kind !== "guest") return null;
  return (
    <aside className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-card border border-line bg-bg-raised p-4 sm:p-5">
      <UserIcon className="hidden size-6 text-accent-text sm:block" />
      <div className="grid flex-1 basis-64 gap-1">
        <h2 className="text-lg">{t.title}</h2>
        <p className="text-sm text-muted">{t.body}</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <LinkButton variant="secondary" href={withReturnPath(localePath(locale, "/register"), pathname)}>
          {t.action}
        </LinkButton>
        <LinkButton variant="ghost" href={withReturnPath(localePath(locale, "/login"), pathname)}>
          {t.login}
        </LinkButton>
      </div>
    </aside>
  );
}
