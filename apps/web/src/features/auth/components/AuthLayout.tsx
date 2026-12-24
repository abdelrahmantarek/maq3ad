import type { ReactNode } from "react";
import { SeatMark } from "@/components/shell/brand";
import { Page } from "@/components/ui/page";
import type { Dictionary, Locale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";

/** The frame of every sign-in page: on paper on phones, from tablets up a white box in the middle. */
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
      <div className="mx-auto grid max-w-narrow grid-cols-1 gap-5 md:max-w-110 md:gap-6 md:rounded-panel md:border md:border-line md:bg-surface md:p-8">
        <MessagesProvider locale={locale} messages={{ auth }}>
          <header className="grid grid-cols-1 justify-items-center gap-1 text-center md:gap-2">
            <SeatMark className="size-9 rounded-control md:mb-1 md:size-12" />
            <h1 className="text-3xl text-green md:text-2xl">{title}</h1>
            <p className="w-full text-muted">{lead}</p>
          </header>
          {children}
        </MessagesProvider>
      </div>
    </Page>
  );
}
