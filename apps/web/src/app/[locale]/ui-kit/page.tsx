import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page, PageHeader } from "@/components/ui/page";
import { isLocale } from "@/i18n";
import { isMock } from "@/lib/api/mode";
import { samples } from "./samples";
import { UiKit } from "./ui-kit";

export const metadata: Metadata = { title: "UI kit", robots: { index: false, follow: false } };

/** Every shared component in every state. Exists in mock mode only, never on the live site. */
export default async function UiKitPage({ params }: PageProps<"/[locale]/ui-kit">) {
  const { locale } = await params;
  if (!isMock || !isLocale(locale)) notFound();
  const s = samples[locale];
  return (
    <Page>
      <PageHeader title={s.title} intro={s.intro} />
      <UiKit s={s} />
    </Page>
  );
}
