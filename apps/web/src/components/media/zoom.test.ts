import { describe, expect, it } from "vitest";
import { contain, maxScale, overThumbnail, pinch, whole, within, zoomAt } from "./zoom";

const stage = { width: 360, height: 640 };
const picture = contain(stage, 3 / 2);

describe("the image viewer's arithmetic", () => {
  it("shows a picture whole, whichever side is the tight one", () => {
    expect(picture).toEqual({ width: 360, height: 240 });
    expect(contain({ width: 1200, height: 600 }, 3 / 2)).toEqual({ width: 900, height: 600 });
  });

  it("keeps what is under the finger under it", () => {
    const point = { x: 60, y: 20 };
    const next = zoomAt(whole, 3, point, picture, stage);
    expect(next.scale).toBe(3);
    // The spot of the picture that was at the point: (point - shift) / scale stays the same.
    expect((point.x - next.x) / next.scale).toBeCloseTo(point.x);
  });

  it("does not let go of the picture's edge, nor of its size", () => {
    expect(within({ scale: 2, x: 999, y: 999 }, picture, stage)).toEqual({ scale: 2, x: 180, y: 0 });
    expect(within({ scale: 0.4, x: 50, y: 50 }, picture, stage)).toEqual(whole);
    expect(zoomAt(whole, 99, { x: 0, y: 0 }, picture, stage).scale).toBe(maxScale);
  });

  it("follows two fingers", () => {
    const next = pinch(whole, [{ x: -50, y: 0 }, { x: 50, y: 0 }], [{ x: -100, y: 0 }, { x: 100, y: 0 }], picture, stage);
    expect(next).toEqual({ scale: 2, x: 0, y: 0 });
  });

  it("lies exactly over the small picture it came from", () => {
    const whole = { left: 0, top: 200, width: 360, height: 240 };
    const small = { left: 16, top: 62, width: 328, height: 160 };
    const { transform, inset, scale } = overThumbnail(small, { x: 0.5, y: 0.6 }, whole);
    expect(scale).toBeCloseTo(328 / 360);
    const [top, right, bottom, left] = inset.split(" ").map(parseFloat) as [number, number, number, number];
    expect(left).toBeCloseTo(0);
    expect(right).toBeCloseTo(0);
    // What is left between the cuts is as high as the small picture.
    expect((whole.height - top - bottom) * scale).toBeCloseTo(small.height);
    const [x, y] = /translate\((.+)px, (.+)px\)/.exec(transform)!.slice(1).map(Number) as [number, number];
    expect(whole.left + 180 + x - (360 * scale) / 2).toBeCloseTo(small.left);
    expect(whole.top + 120 + y - (240 * scale) / 2 + top * scale).toBeCloseTo(small.top);
  });
});
