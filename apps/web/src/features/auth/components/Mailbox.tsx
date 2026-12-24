"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MailIcon } from "@/components/ui/icons";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { authApi, type MailboxMessage } from "../api";

/**
 * Shows the message the site would have e-mailed. Only the mock keeps one, so on a real
 * server this renders nothing. Mount it once the message has been sent.
 */
export function Mailbox({ kind }: { kind: MailboxMessage["kind"] }) {
  const locale = useLocale();
  const t = useMessages("auth").mailbox;
  const [message, setMessage] = useState<MailboxMessage | null>(null);

  useEffect(() => {
    let current = true;
    void authApi.mailbox().then((messages) => {
      if (current) setMessage(messages.find((entry) => entry.kind === kind) ?? null);
    });
    return () => {
      current = false;
    };
  }, [kind]);

  if (!message) return null;
  return (
    <section className="drop grid gap-1.5 rounded-card border border-dashed border-line bg-bg-raised p-3.5 md:gap-2 md:p-4">
      <h2 className="flex items-center gap-2 text-base">
        <MailIcon className="text-accent-text" />
        {t.title}
      </h2>
      <p className="text-sm text-muted">{t.body}</p>
      <p>
        <Link className="link inline-flex min-h-11 items-center" href={localePath(locale, message.path)}>
          {t[kind]}
        </Link>
      </p>
    </section>
  );
}
