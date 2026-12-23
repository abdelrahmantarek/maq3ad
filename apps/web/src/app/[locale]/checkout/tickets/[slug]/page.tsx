import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { matchParams, readMatch } from "@/features/matches/server/season";
import { CheckoutFallback, CheckoutScreen } from "@/features/tickets/components/CheckoutScreen";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";

type Props = PageProps<"/[locale]/checkout/tickets/[slug]">;

export const generateStaticParams = matchParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { tickets: t } = await getDictionary(locale);
  return { title: t.checkout.title, robots: { index: false } };
}

export default function CheckoutPage({ params }: Props) {
  return (
    <Suspense>
      <Checkout params={params} />
    </Suspense>
  );
}

async function Checkout({ params }: { params: Props["params"] }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [{ matches, tickets }, match] = await Promise.all([getDictionary(locale), readMatch(slug)]);
  if (match === "missing") notFound();
  return (
    <MessagesProvider locale={locale} messages={{ matches, tickets }}>
      {/* What is held, and which order is meant, only the visitor's browser knows. */}
      <Suspense fallback={<CheckoutFallback />}>
        <CheckoutScreen key={slug} slug={slug} snapshot={match} />
      </Suspense>
    </MessagesProvider>
  );
}
