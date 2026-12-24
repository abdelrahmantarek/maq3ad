import { getImageProps } from "next/image";
import type { CSSProperties } from "react";
import stadiumWide from "@/assets/hero-stadium-wide.jpg";
import stadium from "@/assets/hero-stadium.jpg";
import { LinkButton } from "@/components/ui/button";
import { Words } from "@/components/ui/words";
import type { Dictionary, Locale } from "@/i18n";
import { localePath } from "@/lib/routes";

/** A place in the page's opening, counted in steps (styles/motion.css). */
const turn = (d: number) => ({ "--d": d }) as CSSProperties;

/**
 * A ticket to the stadium: green stands by day and one orange seat, yours. The pictures come
 * from our own 3D scene. On a phone the words are the ticket's lower part; from tablets up they
 * lie on the picture (styles/globals.css).
 */
export function Hero({ locale, title, t }: { locale: Locale; title: string; t: Dictionary["home"]["hero"] }) {
  return (
    <div className="shell pt-4 md:pt-6">
      <div className="mq-hero relative flex flex-col rounded-panel border border-line bg-surface md:justify-center md:border-0 md:bg-green">
        <div className="mq-hero-art max-md:scallop-x">
          <div className="mq-hero-frame">
            <Stadium alt={t.image} />
          </div>
        </div>
        <div
          aria-hidden="true"
          className="cut-x md:absolute md:inset-x-0 md:top-1/2 md:[--mq-cut-dash:transparent] md:[--mq-cut-edge:transparent]"
        />
        <div className="relative grid justify-items-center gap-5 px-4 pt-4 pb-5 text-center sm:px-6 md:mx-auto md:max-w-240 md:gap-6 md:px-12 md:py-10 md:text-green-ink md:short:gap-4 md:short:py-5">
          <div className="grid justify-items-center gap-2 md:gap-3">
            <h1 className="text-3xl md:text-4xl md:max-lg:max-w-160 md:short:max-w-none md:short:text-2xl" data-load="words" style={turn(0)}>
              <Words text={title} />
            </h1>
            <p className="max-w-136 text-sm text-muted md:text-base md:text-green-ink" data-load="up" style={turn(4)}>
              {t.text}
            </p>
          </div>
          <div
            className="flex w-full max-w-104 flex-wrap justify-center gap-3 [&>*]:flex-1 [&>*]:basis-32 [&>*]:px-2"
            data-load="up"
            style={turn(6)}
          >
            <LinkButton size="lg" variant="green" href={localePath(locale, "/pitches")}>
              {t.pitch}
            </LinkButton>
            <LinkButton size="lg" href={localePath(locale, "/matches")}>
              {t.seat}
            </LinkButton>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Two pictures of one scene, and the browser loads only the one that fits the ticket's shape. */
function Stadium({ alt }: { alt: string }) {
  const common = { alt, quality: 70, loading: "eager", fetchPriority: "high" } as const;
  const wide = getImageProps({ ...common, src: stadiumWide, sizes: "(min-width: 80rem) 75rem, 94vw" }).props;
  const phone = getImageProps({ ...common, src: stadium, sizes: "94vw" }).props;
  return (
    <picture>
      <source media="(width >= 64rem)" srcSet={wide.srcSet} sizes={wide.sizes} />
      <img {...phone} alt={alt} className="size-full object-cover" />
    </picture>
  );
}
