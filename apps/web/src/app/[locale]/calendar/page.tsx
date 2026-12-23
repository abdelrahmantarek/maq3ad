import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { BookingsIcon } from "@/components/ui/icons";
import { Page, PageHeader } from "@/components/ui/page";
import { CalendarSkeleton, CalendarView } from "@/features/schedule/components/calendar/CalendarView";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/calendar">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { schedule } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/calendar", ...schedule.calendar.meta });
}

export default async function CalendarPage({ params }: PageProps<"/[locale]/calendar">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { common, schedule } = await getDictionary(locale);
  const t = schedule.calendar;
  return (
    <Page>
      <PageHeader
        title={t.title}
        intro={t.lead}
        action={
          <LinkButton variant="secondary" icon={<BookingsIcon />} href={localePath(locale, "/bookings")}>
            {common.nav.bookings}
          </LinkButton>
        }
      />
      <MessagesProvider locale={locale} messages={{ schedule }}>
        <Suspense fallback={<CalendarSkeleton />}>
          <CalendarView />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}
