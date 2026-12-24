import Image from "next/image";
import type { CSSProperties } from "react";
import stadium from "@/assets/hero-stadium.jpg";
import { LinkButton } from "@/components/ui/button";
import { Words } from "@/components/ui/words";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";

/** A place in the page's opening, counted in steps (styles/motion.css). */
const turn = (d: number) => ({ "--d": d }) as CSSProperties;

/**
 * The stadium at night with one seat lit: yours. The picture comes from our own 3D scene.
 * The page opens like the stadium does: the floodlights come up, the words rise, the seat's
 * own light comes on, and one light passes over the way to it.
 */
export function Hero({ locale, title, t }: { locale: Locale; title: string; t: Dictionary["home"]["hero"] }) {
  return (
    <div className="mq-hero relative" data-spot-within="">
      <div className="mq-hero-art" data-spot="">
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
        <div className="mq-hero-copy grid gap-5 pb-10 md:grid-cols-[1fr_auto] md:items-end md:gap-x-10 beside:w-full beside:max-w-160 beside:grid-cols-1 beside:gap-6 beside:py-16 short:gap-4 short:py-6">
          <div className="grid gap-3 beside:gap-5 short:gap-2">
            <h1 className="text-4xl short:max-w-88 short:text-3xl" data-load="words" style={turn(0)}>
              <Words text={title} />
            </h1>
            <p className="max-w-128 text-muted lg:text-lg short:max-w-96 short:text-sm" data-load="up" style={turn(4)}>
              {t.text}
            </p>
          </div>
          <div
            className="flex flex-wrap gap-3 md:flex-col beside:flex-row [&>*]:max-sm:flex-1 [&>*]:max-sm:basis-36 [&>*]:max-sm:px-2"
            data-load="up"
            style={turn(6)}
          >
            <LinkButton size="lg" href={localePath(locale, "/matches")} className="isolate">
              {t.seat}
              <span className="sheen -z-1" style={turn(18)} aria-hidden="true" />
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
