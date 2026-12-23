import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { CalendarIcon } from "@/components/ui/icons";
import { Page, PageHeader } from "@/components/ui/page";
import { BookingsSkeleton, BookingsView } from "@/features/schedule/components/BookingsView";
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
      <PageHeader
        title={t.title}
        intro={t.lead}
        action={
          <LinkButton variant="secondary" icon={<CalendarIcon />} href={localePath(locale, "/calendar")}>
            {t.toCalendar}
          </LinkButton>
        }
      />
      <MessagesProvider locale={locale} messages={{ schedule, auth }}>
        <Suspense fallback={<BookingsSkeleton />}>
          <BookingsView />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}
