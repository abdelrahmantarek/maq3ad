import type { ReactNode } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { Page } from "@/components/ui/page";
import type { Dictionary, Locale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";

/**
 * The frame of every sign-in page: the form on its own on phones; from laptops up, next to
 * what an account is good for.
 */
export function AuthLayout({
  locale,
  auth,
  title,
  lead,
  children,
}: {
  locale: Locale;
  auth: Dictionary["auth"];
  title: string;
  /** The line under the title; text that depends on the session comes as a client component. */
  lead: ReactNode;
  children: ReactNode;
}) {
  return (
    <Page>
      <div className="mx-auto grid max-w-narrow items-start gap-10 lg:max-w-240 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-14">
        <div className="grid grid-cols-1 gap-6">
          <MessagesProvider locale={locale} messages={{ auth }}>
            <header className="grid gap-2">
              <h1 className="text-3xl">{title}</h1>
              <p className="text-muted">{lead}</p>
            </header>
            {children}
          </MessagesProvider>
        </div>
        <Why t={auth.why} />
      </div>
    </Page>
  );
}

function Why({ t }: { t: Dictionary["auth"]["why"] }) {
  return (
    <aside className="hidden gap-5 rounded-panel border border-line-soft bg-bg-raised bg-[radial-gradient(100%_90%_at_100%_0%,var(--mq-accent-soft),transparent_60%)] p-8 lg:mt-2 lg:grid">
      <h2 className="text-2xl">{t.title}</h2>
      <ul className="grid gap-4">
        {t.points.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-seat bg-accent-soft text-accent-text">
              <CheckIcon className="size-4" />
            </span>
            <span className="text-muted">{point}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
