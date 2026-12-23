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
      <div className="shell relative lg:flex lg:min-h-[inherit] lg:items-center">
        <div className="grid gap-5 pb-10 md:grid-cols-[1fr_auto] md:items-end md:gap-x-10 lg:w-full lg:max-w-160 lg:grid-cols-1 lg:gap-6 lg:py-16">
          <div className="grid gap-3 lg:gap-5">
            <h1 className="text-4xl">{title}</h1>
            <p className="max-w-128 text-muted lg:text-lg">{t.text}</p>
          </div>
          <div className="flex flex-wrap gap-3 md:max-lg:flex-col [&>*]:max-sm:flex-1 [&>*]:max-sm:basis-36 [&>*]:max-sm:px-2">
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
