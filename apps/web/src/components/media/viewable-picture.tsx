"use client";

import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { Locale } from "@/i18n/config";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { ExpandIcon } from "./icons";
import type { ImageViewerProps, ViewerImage, ViewerTexts } from "./image-viewer";

/** One language only, like the rest of the site's words, and not before it is needed. */
const words: Record<Locale, () => Promise<{ default: ViewerTexts }>> = {
  ar: () => import("@/i18n/ar/media"),
  en: () => import("@/i18n/en/media"),
};

type Loaded = { Viewer: ComponentType<ImageViewerProps>; texts: ViewerTexts };

/**
 * A picture that opens to its full size: put the small one inside, however it is cropped. It is
 * the site's only way into the image viewer, whose code is fetched at the first press. The small
 * picture stays decoration, and the button over it is what is read out.
 */
export function ViewablePicture({
  images,
  start = 0,
  label,
  className,
  children,
}: {
  /** What the viewer shows: this picture, or all the pictures it is one of. */
  images: readonly ViewerImage[];
  /** Which of them is the one on the page. */
  start?: number;
  /** What a press does, with the thing's name: "View the picture of Nakheel Pitches". */
  label: string;
  className?: string;
  /** The small picture, and what lies over it with `pointer-events-none`. */
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const errors = useMessages("common").errors;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function show() {
    if (busy) return;
    if (!loaded) {
      setBusy(true);
      try {
        const [module, texts] = await Promise.all([import("./image-viewer"), words[locale]()]);
        setLoaded({ Viewer: module.ImageViewer, texts: texts.default });
      } catch {
        toast({ message: errors.network, tone: "danger" });
        return;
      } finally {
        setBusy(false);
      }
    }
    setOpen(true);
  }

  return (
    <div ref={box} className={cx("group relative", className)}>
      {children}
      <button
        type="button"
        data-open-viewer=""
        aria-label={label}
        aria-haspopup="dialog"
        aria-busy={busy || undefined}
        onClick={show}
        className="absolute inset-0 cursor-zoom-in rounded-[inherit] [--mq-focus:var(--mq-green-ink)] focus-visible:-outline-offset-4"
      >
        <span className="absolute end-2.5 top-2.5 grid size-8 place-items-center rounded-full border border-glass-line bg-glass text-green-ink transition-[scale] duration-(--mq-base) group-hover:scale-110 md:end-4 md:top-4 md:size-10">
          {busy ? <Spinner className="size-4" /> : <ExpandIcon className="size-4 md:size-5" />}
        </span>
      </button>
      {loaded && open ? (
        <loaded.Viewer
          images={images}
          start={start}
          texts={loaded.texts}
          thumbnail={() => box.current?.querySelector("img") ?? null}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
