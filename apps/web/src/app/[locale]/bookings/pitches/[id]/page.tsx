import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { locale as currentLocale } from "next/root-params";
import { Suspense } from "react";
import { Page } from "@/components/ui/page";
import { BookingSkeleton } from "@/features/pitches/components/BookingFallback";
import { PitchBookingView } from "@/features/pitches/components/PitchBookingView";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";

type Props = PageProps<"/[locale]/bookings/pitches/[id]">;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  if (!isLocale(locale)) return {};
  return { title: (await getDictionary(locale)).pitches.booking.metaTitle, robots: { index: false } };
}

export default async function PitchBookingPage({ params }: Props) {
  // Not from `params`: the id in there is only known per request, and would hold up the page.
  const locale = await currentLocale();
  if (!isLocale(locale)) notFound();
  const { pitches } = await getDictionary(locale);
  return (
    <Page>
      <MessagesProvider locale={locale} messages={{ pitches }}>
        <Suspense fallback={<BookingSkeleton label={pitches.booking.loading} />}>
          <Booking params={params} />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}

/** The booking belongs to one visitor, so everything about it is read in the browser. */
async function Booking({ params }: Pick<Props, "params">) {
  const { id } = await params;
  return <PitchBookingView key={id} bookingId={id} />;
}
