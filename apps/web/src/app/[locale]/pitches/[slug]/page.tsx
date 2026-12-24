import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page } from "@/components/ui/page";
import { BookingArea } from "@/features/pitches/components/BookingArea";
import { LatePitch } from "@/features/pitches/components/LateCatalogue";
import { PitchHeader } from "@/features/pitches/components/PitchHeader";
import { PitchInfo } from "@/features/pitches/components/PitchInfo";
import { pitchPath } from "@/features/pitches/domain/booking";
import { UrlSearchSync } from "@/features/pitches/hooks/use-url-search";
import { loadPitch, pitchParams } from "@/features/pitches/server";
import { getDictionary, isLocale } from "@/i18n";
import { MessagesProvider } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

export const generateStaticParams = pitchParams;

export async function generateMetadata({ params }: PageProps<"/[locale]/pitches/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const [{ pitches: t }, pitch] = await Promise.all([getDictionary(locale), loadPitch(slug)]);
  if (pitch === "missing") return {};
  return pageMetadata({
    locale,
    path: pitchPath(slug),
    title: pitch ? pitch.name[locale] : t.list.metaTitle,
    description: pitch ? pitch.description[locale] : t.list.metaDescription,
  });
}

export default async function PitchPage({ params }: PageProps<"/[locale]/pitches/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [dict, pitch] = await Promise.all([getDictionary(locale), loadPitch(slug)]);
  if (pitch === "missing") notFound();
  return (
    <Page className="grid content-start gap-5 md:gap-10">
      {pitch ? <PitchHeader pitch={pitch} locale={locale} t={dict.pitches} /> : null}
      <MessagesProvider locale={locale} messages={{ pitches: dict.pitches }}>
        <Suspense fallback={null}>
          <UrlSearchSync />
        </Suspense>
        {pitch ? (
          <BookingArea pitch={pitch}>
            <PitchInfo pitch={pitch} locale={locale} t={dict.pitches} />
          </BookingArea>
        ) : (
          <LatePitch slug={slug} />
        )}
      </MessagesProvider>
    </Page>
  );
}
