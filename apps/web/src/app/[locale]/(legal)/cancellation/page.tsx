import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/legal-page";
import { getDictionary, isLocale } from "@/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/cancellation">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { title, description } = (await getDictionary(locale)).legal.cancellation;
  return pageMetadata({ locale, path: "/cancellation", title, description, index: true });
}

export default async function CancellationPage({ params }: PageProps<"/[locale]/cancellation">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = await getDictionary(locale);
  return <LegalPage locale={locale} dict={dict} doc={dict.legal.cancellation} />;
}
