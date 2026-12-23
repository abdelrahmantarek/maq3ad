import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderFallback, OrderScreen } from "@/features/tickets/components/OrderScreen";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";

type Props = PageProps<"/[locale]/bookings/tickets/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { tickets: t } = await getDictionary(locale);
  return { title: t.order.title, robots: { index: false } };
}

export default function OrderPage({ params }: Props) {
  return (
    <Suspense>
      <Shell params={params} />
    </Suspense>
  );
}

/** The part that is the same for every booking, and so can be shown before the id is known. */
async function Shell({ params }: { params: Props["params"] }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { matches, tickets } = await getDictionary(locale);
  return (
    <MessagesProvider locale={locale} messages={{ matches, tickets }}>
      <Suspense fallback={<OrderFallback />}>
        <Order params={params} />
      </Suspense>
    </MessagesProvider>
  );
}

async function Order({ params }: { params: Props["params"] }) {
  const { id } = await params;
  return <OrderScreen key={id} id={id} />;
}
