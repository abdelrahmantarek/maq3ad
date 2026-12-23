import { HoldRefused } from "@maq3ad/seatmap/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { matchesApi } from "@/features/matches/api";
import { ApiError } from "@/lib/api";
import * as session from "@/lib/session-store";
import { ticketsApi } from "./api";
import { seatSource } from "./seat-source";

const signal = new AbortController().signal;
const word = (error: unknown) => (error instanceof ApiError ? `because ${error.code}` : "because");

beforeEach(() => vi.restoreAllMocks());

describe("the seat source", () => {
  it("asks only for what changed since the answer the screen really has", async () => {
    const data = { revision: 7 } as never;
    const ask = vi.spyOn(matchesApi, "getSeats").mockResolvedValue({ data, etag: '"7-0"' });
    const source = seatSource("m1", word);
    await source.seats(null, signal);
    await source.seats(7, signal);
    await source.seats(6, signal);
    expect(ask.mock.calls.map(([, etag]) => etag)).toEqual([null, '"7-0"', null]);
    ask.mockResolvedValue(null);
    expect(await source.seats(7, signal)).toBeNull();
  });

  it("creates a session for the first seat, and none to let seats go", async () => {
    const ensure = vi.spyOn(session, "ensureSession").mockResolvedValue({} as never);
    const put = vi.spyOn(ticketsApi, "putHold").mockResolvedValue({ seats: [] } as never);
    const drop = vi.spyOn(ticketsApi, "deleteHold").mockResolvedValue();
    const source = seatSource("m1", word);
    expect(await source.hold([])).toBeNull();
    expect(ensure).not.toHaveBeenCalled();
    expect(drop).toHaveBeenCalledWith("m1");
    await source.hold([3, 4]);
    expect(ensure).toHaveBeenCalledOnce();
    expect(put).toHaveBeenCalledWith("m1", [3, 4]);
  });

  it("says why seats were refused, and which ones", async () => {
    vi.spyOn(session, "ensureSession").mockResolvedValue({} as never);
    const put = vi.spyOn(ticketsApi, "putHold");
    const refuse = (code: string, params?: Record<string, unknown>) =>
      put.mockRejectedValueOnce(new ApiError({ status: 409, code, message: "", params }));
    const source = seatSource("m1", word);

    refuse("seats_unavailable", { seats: [4] });
    const taken = await source.hold([3, 4]).catch((error: unknown) => error);
    expect(taken).toBeInstanceOf(HoldRefused);
    expect(taken).toMatchObject({ message: "because seats_unavailable", seats: [4] });

    refuse("sales_closed");
    expect(await source.hold([3]).catch((error: unknown) => error)).toMatchObject({
      message: "because sales_closed",
      seats: [],
    });
  });
});
