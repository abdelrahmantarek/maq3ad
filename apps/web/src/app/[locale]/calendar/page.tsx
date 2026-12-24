import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/ui/page";
import { CalendarSkeleton, CalendarView } from "@/features/schedule/components/calendar/CalendarView";
import { CalendarViews } from "@/features/schedule/components/calendar/CalendarViews";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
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
  const { schedule } = await getDictionary(locale);
  const t = schedule.calendar;
  return (
    <Page>
      <MessagesProvider locale={locale} messages={{ schedule }}>
        <PageHeader
          title={t.title}
          intro={<span className="max-md:hidden">{t.lead}</span>}
          action={
            <Suspense fallback={<div className="h-8 md:h-11" />}>
              <CalendarViews />
            </Suspense>
          }
        />
        <Suspense fallback={<CalendarSkeleton />}>
          <CalendarView />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}
