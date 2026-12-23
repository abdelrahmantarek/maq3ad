import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetClock, serverNow, syncClock } from "./server-time";

const device = Date.parse("2026-12-23T10:00:00Z");
const now = () => new Date(serverNow()).toISOString();

beforeEach(() => vi.useFakeTimers({ now: device }));
afterEach(() => {
  vi.useRealTimers();
  resetClock();
});

it("runs on the server's clock when the device's is wrong", () => {
  syncClock("2026-12-23T12:30:00Z", device, device);
  expect(now()).toBe("2026-12-23T12:30:00.000Z");
  vi.advanceTimersByTime(60_000);
  expect(now()).toBe("2026-12-23T12:31:00.000Z");
});

it("takes the middle of the request as the moment the server read its clock", () => {
  syncClock("2026-12-23T12:30:00Z", device - 400, device);
  expect(now()).toBe("2026-12-23T12:30:00.200Z");
});

it("keeps the quicker of two measurements, until it is old", () => {
  syncClock("2026-12-23T12:30:00Z", device, device);
  syncClock("2026-12-23T12:30:09Z", device - 3000, device);
  expect(now()).toBe("2026-12-23T12:30:00.000Z");
  vi.advanceTimersByTime(6 * 60_000);
  syncClock("2026-12-23T13:00:00Z", Date.now() - 2000, Date.now());
  expect(now()).toBe("2026-12-23T13:00:01.000Z");
});

it("ignores a value that is not a time", () => {
  syncClock("soon", device, device);
  expect(serverNow()).toBe(device);
});
