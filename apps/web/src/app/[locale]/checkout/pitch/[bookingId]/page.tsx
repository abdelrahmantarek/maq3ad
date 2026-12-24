import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { locale as currentLocale } from "next/root-params";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/ui/page";
import { BookingSkeleton } from "@/features/pitches/components/BookingFallback";
import { PitchCheckout } from "@/features/pitches/components/PitchCheckout";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";

type Props = PageProps<"/[locale]/checkout/pitch/[bookingId]">;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  if (!isLocale(locale)) return {};
  return { title: (await getDictionary(locale)).pitches.checkout.metaTitle, robots: { index: false } };
}

export default async function PitchCheckoutPage({ params }: Props) {
  // Not from `params`: the id in there is only known per request, and would hold up the page.
  const locale = await currentLocale();
  if (!isLocale(locale)) notFound();
  const { pitches } = await getDictionary(locale);
  return (
    <Page>
      <PageHeader title={pitches.checkout.title} inBar />
      <MessagesProvider locale={locale} messages={{ pitches }}>
        <Suspense fallback={<BookingSkeleton label={pitches.checkout.loading} />}>
          <Checkout params={params} />
        </Suspense>
      </MessagesProvider>
    </Page>
  );
}

/** The booking belongs to one visitor, so everything about it is read in the browser. */
async function Checkout({ params }: Pick<Props, "params">) {
  const { bookingId } = await params;
  return <PitchCheckout key={bookingId} bookingId={bookingId} />;
}
