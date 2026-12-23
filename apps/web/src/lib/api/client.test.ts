import { describe, expect, it } from "vitest";
import { newRequestId } from "./client";
import { ApiError, isApiError } from "./problem";

describe("api client helpers", () => {
  it("makes request ids the server accepts", () => {
    const id = newRequestId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(newRequestId()).not.toBe(id);
  });

  it("recognises a problem by its code", () => {
    const error = new ApiError({ status: 409, code: "seats_unavailable", message: "x", params: { seats: [4] } });
    expect(isApiError(error, "seats_unavailable")).toBe(true);
    expect(isApiError(error, "not_found")).toBe(false);
    expect(error.params.seats).toEqual([4]);
  });
});
