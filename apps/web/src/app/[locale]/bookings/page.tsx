import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarIcon } from "@/components/ui/icons";
import { Page, PageHeader } from "@/components/ui/page";
import { BookingsSkeleton, BookingsView } from "@/features/schedule/components/BookingsView";
import { OtherPage } from "@/features/schedule/components/OtherPage";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/bookings">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { schedule } = await getDictionary(locale);
  return pageMetadata({ locale, path: "/bookings", ...schedule.bookings.meta });
}

export default async function BookingsPage({ params }: PageProps<"/[locale]/bookings">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { auth, schedule } = await getDictionary(locale);
  const t = schedule.bookings;
  return (
    <Page>
      <div className="relative">
        <PageHeader
          title={t.title}
          intro={t.lead}
          action={
            <OtherPage icon={<CalendarIcon />} href={localePath(locale, "/calendar")}>
              {t.toCalendar}
            </OtherPage>
          }
        />
      </div>
      <MessagesProvider locale={locale} messages={{ schedule, auth }}>
        <Suspense fallback={<BookingsSkeleton />}>
          <BookingsView />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}
