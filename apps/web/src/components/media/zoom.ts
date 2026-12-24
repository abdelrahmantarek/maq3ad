/** The arithmetic of the image viewer. Points and shifts are in pixels, measured from the middle of the stage. */
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
/** How far a picture is enlarged, and where its middle is. */
export type View = Point & { scale: number };
type Box = Size & { left: number; top: number };

/** The whole picture, in the middle. */
export const whole: View = { scale: 1, x: 0, y: 0 };
export const maxScale = 4;
/** What a double tap enlarges to. */
export const tapScale = 2.5;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The largest size of a picture that the stage shows without cutting anything off. */
export function contain(stage: Size, ratio: number): Size {
  const width = Math.min(stage.width, stage.height * ratio);
  return { width, height: width / ratio };
}

/** Never smaller than whole, and never dragged further than its own edge. */
export function within(view: View, picture: Size, stage: Size): View {
  const scale = clamp(view.scale, 1, maxScale);
  const [x, y] = [(picture.width * scale - stage.width) / 2, (picture.height * scale - stage.height) / 2];
  // Adding zero turns -0 into 0.
  return { scale, x: clamp(view.x, -Math.max(0, x), Math.max(0, x)) + 0, y: clamp(view.y, -Math.max(0, y), Math.max(0, y)) + 0 };
}

/** Enlarges to a scale while what is at the point stays under it. */
export function zoomAt(view: View, scale: number, point: Point, picture: Size, stage: Size): View {
  const by = clamp(scale, 1, maxScale) / view.scale;
  return within(
    { scale: view.scale * by, x: point.x - (point.x - view.x) * by, y: point.y - (point.y - view.y) * by },
    picture,
    stage,
  );
}

/** Two fingers moved: what was between them still is. */
export function pinch(view: View, before: [Point, Point], after: [Point, Point], picture: Size, stage: Size): View {
  const from = middle(...before);
  const to = middle(...after);
  const by = distance(...after) / Math.max(1, distance(...before));
  const moved = { ...view, x: view.x + to.x - from.x, y: view.y + to.y - from.y };
  return zoomAt(moved, view.scale * by, to, picture, stage);
}

/**
 * How the whole picture has to be moved, shrunk and cut to lie exactly over a small one that
 * shows a part of it (`object-fit: cover`). `at` is that one's object-position, 0 to 1.
 */
export function overThumbnail(thumbnail: Box, at: Point, picture: Box): { transform: string; inset: string; scale: number } {
  const scale = Math.max(thumbnail.width / picture.width, thumbnail.height / picture.height);
  const hidden = { x: picture.width * scale - thumbnail.width, y: picture.height * scale - thumbnail.height };
  const left = thumbnail.left - hidden.x * at.x;
  const top = thumbnail.top - hidden.y * at.y;
  const x = left + (picture.width * scale) / 2 - (picture.left + picture.width / 2);
  const y = top + (picture.height * scale) / 2 - (picture.top + picture.height / 2);
  const cut = [hidden.y * at.y, hidden.x * (1 - at.x), hidden.y * (1 - at.y), hidden.x * at.x];
  return {
    transform: `translate(${x}px, ${y}px) scale(${scale})`,
    inset: cut.map((side) => `${side / scale}px`).join(" "),
    scale,
  };
}
