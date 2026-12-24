import Image from "next/image";
import stadium from "@/assets/hero-stadium.jpg";
import { LinkButton } from "@/components/ui/button";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";

/** The stadium at night with one seat lit: yours. The picture comes from our own 3D scene. */
export function Hero({ locale, title, t }: { locale: Locale; title: string; t: Dictionary["home"]["hero"] }) {
  return (
    <div className="mq-hero relative">
      <div className="mq-hero-art">
        <div className="mq-hero-frame">
          <Image
            src={stadium}
            alt={t.image}
            preload
            fetchPriority="high"
            quality={70}
            sizes="(min-width: 96rem) 60rem, (min-width: 64rem) 62vw, 100vw"
            className="size-full"
          />
          <span className="mq-hero-glow" aria-hidden="true" />
        </div>
      </div>
      <div className="shell relative beside:flex beside:min-h-[inherit] beside:items-center">
        <div className="grid gap-4 pb-7 md:grid-cols-[1fr_auto] md:items-end md:gap-x-10 md:gap-y-5 md:pb-10 beside:w-full beside:max-w-160 beside:grid-cols-1 beside:gap-6 beside:py-16 short:gap-4 short:py-6">
          <div className="grid gap-2 md:gap-3 beside:gap-5 short:gap-2">
            <h1 className="text-4xl short:max-w-88 short:text-3xl">{title}</h1>
            <p className="max-w-128 text-muted lg:text-lg short:max-w-96 short:text-sm">{t.text}</p>
          </div>
          <div className="flex flex-wrap gap-2.5 md:flex-col md:gap-3 beside:flex-row [&>*]:max-sm:flex-1 [&>*]:max-sm:basis-32 [&>*]:max-sm:px-2">
            <LinkButton size="lg" href={localePath(locale, "/matches")}>
              {t.seat}
            </LinkButton>
            <LinkButton size="lg" variant="secondary" href={localePath(locale, "/pitches")}>
              {t.pitch}
            </LinkButton>
          </div>
        </div>
      </div>
    </div>
  );
}
