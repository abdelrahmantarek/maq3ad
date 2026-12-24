import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLICK_WAIT, watchPresses } from "./press";

describe("what waits for a press to end", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const page = () => {
    const source = new EventTarget();
    const send = (type: string) => source.dispatchEvent(new Event(type));
    return { send, gate: watchPresses(source) };
  };

  it("runs at once when nothing is pressed, as when a field is left with the keyboard", () => {
    const { gate } = page();
    const run = vi.fn();
    gate.afterPress(run);
    expect(run).toHaveBeenCalledOnce();
  });

  it("waits for the click of a press, and runs after the click's own handlers", () => {
    const { gate, send } = page();
    const order: string[] = [];
    send("pointerdown");
    gate.afterPress(() => order.push("message"));
    send("pointerup");
    expect(order).toEqual([]);

    send("click");
    order.push("click handled");
    expect(order).toEqual(["click handled"]);
    vi.advanceTimersByTime(0);
    expect(order).toEqual(["click handled", "message"]);
  });

  it("stops waiting for a click that does not come", () => {
    const { gate, send } = page();
    const run = vi.fn();
    send("pointerdown");
    gate.afterPress(run);
    send("pointerup");
    vi.advanceTimersByTime(CLICK_WAIT - 1);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledOnce();
  });

  it("keeps waiting while the finger is down, however long", () => {
    const { gate, send } = page();
    const run = vi.fn();
    send("pointerdown");
    gate.afterPress(run);
    vi.advanceTimersByTime(60_000);
    expect(run).not.toHaveBeenCalled();
    send("pointercancel");
    vi.advanceTimersByTime(CLICK_WAIT);
    expect(run).toHaveBeenCalledOnce();
  });

  it("starts over when a second press begins before the first one's click", () => {
    const { gate, send } = page();
    const run = vi.fn();
    send("pointerdown");
    gate.afterPress(run);
    send("pointerup");
    vi.advanceTimersByTime(CLICK_WAIT - 1);
    send("pointerdown");
    vi.advanceTimersByTime(CLICK_WAIT);
    expect(run).not.toHaveBeenCalled();
    send("pointerup");
    send("click");
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledOnce();
  });

  it("lets go when the page loses the press to another window", () => {
    const { gate, send } = page();
    const run = vi.fn();
    send("pointerdown");
    gate.afterPress(run);
    send("blur");
    expect(run).toHaveBeenCalledOnce();
    // And is not left pressed for whatever comes next.
    const next = vi.fn();
    gate.afterPress(next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("runs what waited in the order it was asked, once", () => {
    const { gate, send } = page();
    const order: number[] = [];
    send("pointerdown");
    gate.afterPress(() => order.push(1));
    gate.afterPress(() => order.push(2));
    send("pointerup");
    send("click");
    vi.advanceTimersByTime(CLICK_WAIT * 2);
    expect(order).toEqual([1, 2]);
  });
});
