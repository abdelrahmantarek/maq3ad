import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ArrowEndIcon, PitchIcon, ShieldIcon, StadiumIcon, TrophyIcon } from "@/components/ui/icons";
import { Title, Words } from "@/components/ui/words";
import type { Dictionary, Locale } from "@/i18n";
import { cx } from "@/lib/cx";
import { localePath } from "@/lib/routes";

/** A place in the page's opening, counted in steps (styles/motion.css). */
const turn = (d: number) => ({ "--d": d }) as CSSProperties;

/**
 * What the site is, in one line, a stadium on a match night, and the two ways in. On a phone the
 * ways in stand side by side under the picture; on a wide screen they stand next to it.
 */
export function Hero({
  locale,
  t,
  competition,
}: {
  locale: Locale;
  t: Dictionary["home"]["hero"];
  /** The competition of the next match, written on the picture. */
  competition: string | null;
}) {
  return (
    <div className="grid gap-2.5 md:gap-5">
      <div className="grid gap-1 md:gap-1.5 lg:flex lg:items-end lg:justify-between lg:gap-10">
        <h1 className="text-4xl" data-load="words" style={turn(0)}>
          <Words text={t.title} />
        </h1>
        <p className="max-w-136 text-base text-muted md:text-lg lg:max-w-100 lg:pb-3.5" data-load="up" style={turn(4)}>
          {t.text}
        </p>
      </div>

      <div className="mt-0.5 grid gap-2.5 md:gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div
          data-pointer="drift"
          className="mq-hero relative h-40 overflow-clip rounded-panel bg-green shadow-raised md:h-92 lg:h-auto lg:min-h-112"
        >
          <div className="mq-hero-frame absolute inset-0">
            <div className="mq-hero-drift relative size-full">
              <Image
                src="/photos/stadium-hero.jpg"
                alt={t.image}
                fill
                loading="eager"
                fetchPriority="high"
                quality={70}
                sizes="(min-width: 80rem) 51rem, (min-width: 64rem) 62vw, 94vw"
                className="object-cover"
              />
            </div>
          </div>
          <div aria-hidden="true" className="absolute inset-0 bg-(image:--mq-shade-thin)" />
          {competition ? (
            <p
              data-load="up"
              style={turn(5)}
              className="absolute start-2.5 top-2.5 inline-flex max-w-[calc(100%-1.25rem)] items-center gap-1.5 rounded-full border border-glass-line bg-glass px-2.5 py-0.75 md:gap-2 text-xs font-bold text-green-ink backdrop-blur-sm md:start-4 md:top-4 md:px-4 md:py-2 md:text-sm"
            >
              <TrophyIcon className="size-3.5 md:size-4.5" />
              {competition}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:gap-5 lg:grid-cols-1">
          <WayIn
            primary
            href={localePath(locale, "/matches")}
            icon={<StadiumIcon />}
            title={t.seat}
            text={t.seatText}
            place={6}
          />
          <WayIn
            href={localePath(locale, "/pitches")}
            icon={<PitchIcon />}
            title={t.pitch}
            text={t.pitchText}
            place={7}
          />
        </div>
      </div>

      <div
        data-load="up"
        style={turn(9)}
        className="flex items-center gap-2.5 rounded-card border border-accent-line bg-accent-soft px-3 py-2 md:gap-3.5 md:px-5 md:py-4"
      >
        <ShieldIcon className="size-5 shrink-0 text-green md:size-7" />
        <p className="grid text-sm text-muted">
          <strong className="text-base text-green md:text-lg">{t.promise}</strong>
          {t.promiseText}
        </p>
      </div>
    </div>
  );
}

/** One of the two ways into the site: a large card that is one link, with a ring in its corner. */
function WayIn({
  href,
  icon,
  title,
  text,
  place,
  primary = false,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  text: string;
  place: number;
  primary?: boolean;
}) {
  return (
    <div data-load="up" style={turn(place)} className="grid">
      <Link
        href={href}
        transitionTypes={["forward"]}
        data-pointer="lean"
        className={cx(
          "group relative flex min-h-32 flex-col items-start gap-1 overflow-clip rounded-panel border p-3 md:min-h-53 md:gap-2 md:p-5",
          "after:absolute after:-start-9 after:-bottom-15 after:size-24 after:rounded-full after:border-16 md:after:-start-11.5 md:after:-bottom-21.5 md:after:size-37.5 md:after:border-26",
          primary
            ? "action border-transparent text-green-ink shadow-action after:border-(--mq-ring-on-green)"
            : "border-line bg-surface shadow-raised after:border-(--mq-ring)",
        )}
      >
        {primary ? <span aria-hidden="true" className="mq-glow" /> : null}
        <span
          className={cx(
            "mb-0.5 grid size-8.5 place-items-center rounded-control md:size-14 [&_svg]:size-4.5 md:[&_svg]:size-7",
            primary ? "border border-glass-line bg-green-ink/15" : "bg-accent-soft text-green",
          )}
        >
          {icon}
        </span>
        <span className="text-lg leading-snug font-bold md:text-xl">
          <Title text={title} />
        </span>
        <span className={cx("text-xs md:text-sm", primary ? "text-green-muted" : "text-muted")}>{text}</span>
        <span
          className={cx(
            "relative z-1 mt-auto grid size-6.5 place-items-center self-end rounded-full md:size-11",
            primary ? "bg-surface text-green" : "bg-accent-soft text-green",
          )}
        >
          <ArrowEndIcon className="size-3.5 transition-transform duration-(--mq-base) group-hover:translate-x-[calc(0.1875rem*var(--mq-dir))] md:size-5" />
        </span>
      </Link>
    </div>
  );
}
