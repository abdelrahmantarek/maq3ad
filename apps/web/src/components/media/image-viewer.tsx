"use client";

import Image from "next/image";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { play, readingDirection } from "@/components/motion/play";
import { Button, IconButton } from "@/components/ui/button";
import { AlertIcon, ChevronEndIcon, ChevronStartIcon, CloseIcon, MinusIcon, PlusIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import type media from "@/i18n/ar/media";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { contain, distance, maxScale, overThumbnail, pinch, tapScale, whole, within, zoomAt, type Point, type Size, type View } from "./zoom";

export type ViewerTexts = typeof media;
/** An address on this site or elsewhere, or a file the visitor has just chosen. */
export type ViewerImage = { src: string | Blob; alt: string };

export type ImageViewerProps = {
  images: readonly ViewerImage[];
  /** The one to open on. */
  start: number;
  texts: ViewerTexts;
  /** The small picture it opens out of and goes back into. */
  thumbnail: () => HTMLImageElement | null;
  onClose: () => void;
};

/** Marks the entry in the browser's history that "back" leaves to close the viewer. */
const mark = "mqViewer";
const zoomStep = 1.5;
const arrowStep = 64;
/** A finger that moved less than this has tapped. */
const tapSlack = 10;
const doubleTap = 300;
/** How far the picture is pulled aside to turn to the next one. */
const turnAt = 56;

const glass = "border border-glass-line bg-glass text-green-ink";
const glassButton = "text-green-ink! hover:bg-green-hover! aria-disabled:opacity-45";

/**
 * Pictures at their full size, never cropped: pinched, double-tapped, dragged, turned with the
 * wheel, the keys or the buttons. Escape, the close button and the browser's "back" all close it.
 * Rendered only while it is open, by ViewablePicture.
 */
export function ImageViewer({ images, start, texts: t, thumbnail, onClose }: ImageViewerProps) {
  const locale = useLocale();
  const common = useMessages("common");
  const dialog = useRef<HTMLDialogElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const zoomed = useRef<HTMLDivElement>(null);
  const flying = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  const [index, setIndex] = useState(start);
  const image = images[index]!;
  const [stage, setStage] = useState<Size>({ width: 0, height: 0 });
  /** What the small picture knows already: its shape, and a first look at it. */
  const [first] = useState(() => {
    const small = thumbnail();
    return small?.naturalWidth ? { ratio: small.naturalWidth / small.naturalHeight, src: small.currentSrc } : null;
  });
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const ratio = ratios[index] ?? (index === start ? first?.ratio : undefined) ?? 3 / 2;
  const picture = contain(stage, ratio);

  /** `smooth`: it was a button or a tap, not a finger that leads the picture. */
  const [view, setView] = useState<View & { smooth: boolean }>({ ...whole, smooth: false });
  const [pull, setPull] = useState(0);
  const percent = formatNumber(Math.round(view.scale * 100), locale);

  const lead = (change: (view: View) => View) => setView((now) => ({ ...change(now), smooth: false }));
  const go = (change: (view: View) => View) => setView((now) => ({ ...change(now), smooth: true }));
  const zoomTo = (scale: (now: number) => number, point: Point = { x: 0, y: 0 }) =>
    go((now) => zoomAt(now, scale(now.scale), point, picture, stage));

  function turnTo(next: number) {
    setPull(0);
    if (!images[next]) return;
    const side = Math.sign(next - index) * readingDirection(stageBox.current!);
    setIndex(next);
    setView({ ...whole, smooth: false });
    if (flying.current) play(flying.current, { opacity: 0, translate: `${3 * side}rem 0` });
  }

  /** Where the whole picture lies over the small one. Null where there is no small one in sight. */
  function overSmall(): Keyframe | null {
    const small = index === start ? thumbnail() : null;
    const box = small?.getBoundingClientRect();
    if (!small || !box?.width || !picture.width) return null;
    const { borderRadius } = getComputedStyle(small.closest("[class*=rounded]") ?? small);
    const [x = 0.5, y = 0.5] = getComputedStyle(small)
      .objectPosition.split(" ")
      .map((part) => (part.endsWith("%") ? parseFloat(part) / 100 : 0.5));
    const place = { left: (stage.width - picture.width) / 2, top: (stage.height - picture.height) / 2, ...picture };
    const { transform, inset, scale } = overThumbnail(box, { x, y }, place);
    return { transform, clipPath: `inset(${inset} round ${(parseFloat(borderRadius) || 0) / scale}px)` };
  }
  const flat: Keyframe = { transform: "none", clipPath: "inset(0 round 0px)" };

  /** Runs the way out once, whoever asks. "Back" has already left the history entry; the others leave it here. */
  async function leave(byHistory = false) {
    if (leaving.current) return;
    leaving.current = true;
    if (!byHistory && window.history.state?.[mark]) window.history.back();
    const small = overSmall();
    const ways: (Animation | null | undefined)[] = [
      ground.current && play(ground.current, [{ opacity: 1 }, { opacity: 0 }]),
      tools.current && play(tools.current, [{ opacity: 1 }, { opacity: 0 }], { duration: "--mq-fast" }),
      zoomed.current && small && play(zoomed.current, [{ transform: zoomed.current.style.transform }, { transform: place(whole, 0) }]),
      flying.current && play(flying.current, small ? [flat, small] : [{ opacity: 1 }, { opacity: 0 }]),
    ];
    // What has faded stays away until the slowest is done.
    for (const way of ways) way?.effect?.updateTiming({ fill: "both" });
    await Promise.allSettled(ways.map((way) => way?.finished));
    dialog.current?.close();
    onClose();
  }
  const leaveByHistory = useEffectEvent(() => void leave(true));
  const arrive = useEffectEvent(() => {
    const small = overSmall();
    if (ground.current) play(ground.current, [{ opacity: 0 }, { opacity: 1 }]);
    if (tools.current) play(tools.current, [{ opacity: 0 }, { opacity: 1 }], { duration: "--mq-slow" });
    if (flying.current)
      play(flying.current, small ? [small, flat] : [{ opacity: 0 }, { opacity: 1 }], { duration: "--mq-slow", easing: "--mq-expo" });
  });

  useLayoutEffect(() => {
    const element = dialog.current;
    const box = stageBox.current;
    if (!element || !box) return;
    if (!element.open) element.showModal();
    const measure = () => setStage({ width: box.clientWidth, height: box.clientHeight });
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(box);
    // An entry of its own, so that "back" closes the viewer and not the page behind it.
    if (!window.history.state?.[mark]) window.history.pushState({ ...window.history.state, [mark]: true }, "");
    const onPop = () => leaveByHistory();
    window.addEventListener("popstate", onPop);
    return () => {
      watcher.disconnect();
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  // Once the stage has a size, and only then: the way in starts from the small picture.
  const measured = stage.width > 0;
  useLayoutEffect(() => {
    if (measured) arrive();
  }, [measured]);

  // Another size of the window: what was enlarged stays inside the new edges.
  const [fitted, setFitted] = useState(stage);
  if (fitted !== stage) {
    setFitted(stage);
    setView({ ...within(view, picture, stage), smooth: false });
  }

  // React listens to the wheel passively, where the page's own zoom cannot be held back.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const point = fromMiddle(event);
    lead((now) => zoomAt(now, now.scale * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), point, picture, stage));
  });
  useEffect(() => {
    const box = stageBox.current;
    const listener = (event: WheelEvent) => onWheel(event);
    box?.addEventListener("wheel", listener, { passive: false });
    return () => box?.removeEventListener("wheel", listener);
  }, []);

  /* ------------------------------------------------------------- fingers */

  const fingers = useRef(new Map<number, Point>());
  const gesture = useRef({ from: { x: 0, y: 0 }, moved: 0, several: false });
  const lastTap = useRef<{ at: number; point: Point } | null>(null);

  function fromMiddle({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const box = stageBox.current!.getBoundingClientRect();
    return { x: clientX - box.left - box.width / 2, y: clientY - box.top - box.height / 2 };
  }

  /** The next picture was not reached: this one slides back. */
  function letGo() {
    setPull(0);
    go((now) => now);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = fromMiddle(event);
    if (fingers.current.size === 0) gesture.current = { from: point, moved: 0, several: false };
    else gesture.current.several = true;
    fingers.current.set(event.pointerId, point);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const held = fingers.current;
    const last = held.get(event.pointerId);
    if (!last) return;
    const point = fromMiddle(event);
    const before = [...held.values()];
    held.set(event.pointerId, point);
    const after = [...held.values()];
    const { from } = gesture.current;
    gesture.current.moved = Math.max(gesture.current.moved, distance(from, point));
    if (before.length === 2) {
      setPull(0);
      lead((now) => pinch(now, [before[0]!, before[1]!], [after[0]!, after[1]!], picture, stage));
    } else if (before.length === 1 && view.scale > 1) {
      lead((now) => within({ ...now, x: now.x + point.x - last.x, y: now.y + point.y - last.y }, picture, stage));
    } else if (before.length === 1 && images.length > 1 && !gesture.current.several) {
      setPull(point.x - from.x);
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const point = fingers.current.get(event.pointerId);
    fingers.current.delete(event.pointerId);
    if (!point || fingers.current.size > 0) return;
    const { moved, several } = gesture.current;
    if (event.type === "pointercancel" || several) return letGo();
    if (moved < tapSlack) {
      const before = lastTap.current;
      const again = before && event.timeStamp - before.at < doubleTap && distance(before.point, point) < 3 * tapSlack;
      lastTap.current = again ? null : { at: event.timeStamp, point };
      if (again) zoomTo((now) => (now > 1 ? 1 : tapScale), point);
      return;
    }
    if (Math.abs(pull) < turnAt) return letGo();
    // Pulled against the reading direction, the next one follows.
    turnTo(index + (pull * readingDirection(event.currentTarget) < 0 ? 1 : -1));
  }

  /* ---------------------------------------------------------------- keys */

  function onKeyDown(event: KeyboardEvent) {
    const [x, y] = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key] ?? [0, 0];
    if (event.key === "+" || event.key === "=") zoomTo((now) => now * zoomStep);
    else if (event.key === "-") zoomTo((now) => now / zoomStep);
    else if (event.key === "0") go(() => whole);
    else if (!x && !y) return;
    else if (view.scale > 1) go((now) => within({ ...now, x: now.x + x! * arrowStep, y: now.y + y! * arrowStep }, picture, stage));
    else if (x) turnTo(index - x * readingDirection(event.currentTarget));
    event.preventDefault();
  }

  return (
    <dialog
      ref={dialog}
      data-viewer=""
      aria-label={image.alt}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        void leave();
      }}
      // The browser may close it without asking, at a second Escape.
      onClose={() => void leave()}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-green-ink [--mq-focus:var(--mq-green-ink)] backdrop:bg-transparent"
    >
      <div ref={ground} className="absolute inset-0 bg-text" />

      <div
        ref={stageBox}
        data-stage=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={cx("absolute inset-0 touch-none overflow-hidden select-none", view.scale > 1 && "cursor-grab active:cursor-grabbing")}
      >
        <div
          ref={zoomed}
          data-picture=""
          data-scale={view.scale}
          className={cx(
            "absolute top-1/2 left-1/2",
            view.smooth && "transition-transform duration-(--mq-base) ease-out",
          )}
          style={{ width: picture.width, height: picture.height, transform: place(view, pull) }}
        >
          <div ref={flying} className="size-full">
            <Picture
              key={index}
              image={image}
              texts={t}
              retry={common.actions.retry}
              preview={index === start ? first?.src : undefined}
              onShape={(shape) => setRatios((known) => (known[index] === shape ? known : { ...known, [index]: shape }))}
            />
          </div>
        </div>
      </div>

      <div ref={tools} className="pointer-events-none absolute inset-0 *:pointer-events-auto">
        <div className="pointer-events-none! absolute inset-x-0 top-0 flex items-center gap-3 ps-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pe-[max(0.75rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))]">
          <p className="min-w-0 flex-1 truncate text-lg font-bold">{image.alt}</p>
          {images.length > 1 ? (
            <p aria-live="polite" className="text-sm tabular-nums">
              {fill(t.count, { n: formatNumber(index + 1, locale), total: formatNumber(images.length, locale) })}
            </p>
          ) : null}
          <IconButton
            label={common.actions.close}
            icon={<CloseIcon />}
            onClick={() => leave()}
            className={cx(glass, glassButton, "pointer-events-auto")}
          />
        </div>

        {images.length > 1 ? (
          <>
            <IconButton
              label={t.previous}
              icon={<ChevronStartIcon />}
              aria-disabled={index === 0 || undefined}
              onClick={() => turnTo(index - 1)}
              className={cx(glass, glassButton, "absolute! start-3 top-1/2 -translate-y-1/2")}
            />
            <IconButton
              label={t.next}
              icon={<ChevronEndIcon />}
              aria-disabled={index === images.length - 1 || undefined}
              onClick={() => turnTo(index + 1)}
              className={cx(glass, glassButton, "absolute! end-3 top-1/2 -translate-y-1/2")}
            />
          </>
        ) : null}

        <div
          role="group"
          aria-label={t.tools}
          className={cx(
            glass,
            "absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center rounded-full",
          )}
        >
          <IconButton
            label={t.zoomOut}
            icon={<MinusIcon />}
            aria-disabled={view.scale <= 1 || undefined}
            onClick={() => zoomTo((now) => now / zoomStep)}
            className={glassButton}
          />
          <button
            type="button"
            aria-label={t.reset}
            title={t.reset}
            onClick={() => go(() => whole)}
            className="min-h-11 min-w-16 rounded-full px-2 text-sm font-bold tabular-nums press hover:bg-green-hover"
          >
            <bdi dir="ltr">{percent}%</bdi>
          </button>
          <IconButton
            label={t.zoomIn}
            icon={<PlusIcon />}
            aria-disabled={view.scale >= maxScale || undefined}
            onClick={() => zoomTo((now) => now * zoomStep)}
            className={glassButton}
          />
        </div>
        <p role="status" className="sr-only">
          {view.scale > 1 ? fill(t.zoom, { percent }) : ""}
        </p>
      </div>
    </dialog>
  );
}

/** The transform of a view: from the middle of the stage, where its box has its corner. */
function place({ x, y, scale }: View, pull: number): string {
  return `translate(calc(-50% + ${x + pull}px), calc(-50% + ${y}px)) scale(${scale})`;
}

/** One picture in its box, with what stands there until it has come and when it does not. */
function Picture({
  image: { src },
  texts: t,
  retry,
  preview,
  onShape,
}: {
  image: ViewerImage;
  texts: ViewerTexts;
  retry: string;
  /** The small picture's own file, which the browser has already. */
  preview?: string;
  onShape: (ratio: number) => void;
}) {
  const address = useAddress(src);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);

  return (
    <div data-state={state} className="relative size-full">
      {/* It stays under the full picture, which would else come in from the dark. */}
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- already in the browser's cache, at this very address
        <img
          src={preview}
          alt=""
          draggable={false}
          className={cx("absolute inset-0 size-full object-contain transition-opacity", state === "failed" && "opacity-25")}
        />
      ) : null}
      {address && state !== "failed" ? (
        <Image
          key={attempt}
          src={address}
          alt=""
          fill
          sizes="150vw"
          quality={70}
          loading="eager"
          draggable={false}
          // Only the site's own pictures go through its image optimizer.
          unoptimized={!address.startsWith("/")}
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
            if (naturalWidth && naturalHeight) onShape(naturalWidth / naturalHeight);
            setState("ready");
          }}
          onError={() => setState("failed")}
          className={cx("object-contain", state === "ready" ? "arrive" : "opacity-0")}
        />
      ) : null}
      {state === "loading" ? (
        <p role="status" className="absolute inset-0 grid place-items-center">
          <span className={cx(glass, "grid size-11 place-items-center rounded-full")}>
            <Spinner />
          </span>
          <span className="sr-only">{t.loading}</span>
        </p>
      ) : null}
      {state === "failed" ? (
        <div
          role="alert"
          // A press here is for the button, not a tap on the picture.
          onPointerDown={(event) => event.stopPropagation()}
          className="absolute top-1/2 left-1/2 grid w-72 max-w-[90vw] -translate-1/2 justify-items-center gap-2 text-center"
        >
          <AlertIcon className="size-7" />
          <p className="text-lg font-bold">{t.failed}</p>
          <p className="text-sm">{t.failedText}</p>
          <Button
            variant="secondary"
            className="mt-1"
            onClick={() => {
              setAttempt((n) => n + 1);
              setState("loading");
            }}
          >
            {retry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** The address of a picture. One made here for a file is given back when the picture goes. */
function useAddress(src: string | Blob): string | null {
  const [made, setMade] = useState<string | null>(null);
  useEffect(() => {
    if (typeof src === "string") return;
    const address = URL.createObjectURL(src);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address exists only from here to the cleanup
    setMade(address);
    return () => URL.revokeObjectURL(address);
  }, [src]);
  return typeof src === "string" ? src : made;
}
