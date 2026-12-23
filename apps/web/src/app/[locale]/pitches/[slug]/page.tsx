import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page } from "@/components/ui/page";
import { BookingArea } from "@/features/pitches/components/BookingArea";
import { PitchHeader } from "@/features/pitches/components/PitchHeader";
import { PitchInfo } from "@/features/pitches/components/PitchInfo";
import { pitchPath } from "@/features/pitches/domain/booking";
import { UrlSearchSync } from "@/features/pitches/hooks/use-url-search";
import { loadPitch, loadPitches } from "@/features/pitches/server";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

export async function generateStaticParams() {
  return (await loadPitches()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/pitches/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const pitch = await loadPitch(slug);
  if (!pitch) return {};
  return pageMetadata({
    locale,
    path: pitchPath(slug),
    title: pitch.name[locale],
    description: pitch.description[locale],
  });
}

export default async function PitchPage({ params }: PageProps<"/[locale]/pitches/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [dict, pitch] = await Promise.all([getDictionary(locale), loadPitch(slug)]);
  if (!pitch) notFound();
  return (
    <Page className="grid content-start gap-8 md:gap-10">
      <PitchHeader pitch={pitch} locale={locale} t={dict.pitches} />
      <MessagesProvider locale={locale} messages={{ pitches: dict.pitches }}>
        <Suspense fallback={null}>
          <UrlSearchSync />
        </Suspense>
        <BookingArea pitch={pitch}>
          <PitchInfo pitch={pitch} locale={locale} t={dict.pitches} />
        </BookingArea>
      </MessagesProvider>
    </Page>
  );
}
