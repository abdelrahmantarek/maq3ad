import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowStartIcon } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/ui/page";
import { isLocale } from "@/i18n";
import { isMock } from "@/lib/api/mode";
import { localePath } from "@/lib/routes";
import { samples } from "../samples";

export const metadata: Metadata = { title: "UI kit: immersive page", robots: { index: false, follow: false } };

/** What `<Page immersive>` leaves of the site's frame. Mock mode only, like the kit itself. */
export default async function ImmersivePage({ params }: PageProps<"/[locale]/ui-kit/immersive">) {
  const { locale } = await params;
  if (!isMock || !isLocale(locale)) notFound();
  const s = samples[locale].immersive;
  return (
    <Page immersive>
      <PageHeader title={s.title} intro={s.intro} />
      <LinkButton href={localePath(locale, "/ui-kit")} variant="secondary" icon={<ArrowStartIcon />}>
        {s.back}
      </LinkButton>
    </Page>
  );
}
