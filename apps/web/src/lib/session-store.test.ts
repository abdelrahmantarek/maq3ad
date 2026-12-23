import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "./legal";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  isMock: false,
  api: vi.fn(),
}));

const { api, ApiError } = await import("@/lib/api");
const { ensureSession, getSession, refreshSession, resetSession, setSessionUser } = await import("./session-store");
const call = vi.mocked(api);

const guest = {
  id: "g1",
  kind: "guest" as const,
  name: null,
  email: null,
  emailVerified: false,
  phone: null,
  locale: "ar" as const,
  marketingConsent: false,
  createdAt: "2026-12-23T10:00:00Z",
};
const legal = { termsVersion: TERMS_VERSION, dataCountry: "DE", transferConsentRequired: true };

beforeEach(resetSession);
afterEach(() => call.mockReset());

describe("session", () => {
  it("behaves as a demo until the server answers", () => {
    expect(getSession()).toMatchObject({ status: "loading", user: null, demo: true });
  });

  it("takes user, demo and legal from the server", async () => {
    call.mockResolvedValueOnce({ user: null, demo: false, legal, serverTime: guest.createdAt });
    await expect(refreshSession()).resolves.toEqual({ status: "ready", user: null, demo: false, legal });
  });

  it("keeps what it knew when the server cannot be asked", async () => {
    setSessionUser(guest);
    call.mockRejectedValueOnce(new ApiError({ status: 0, code: "network_error", message: "" }));
    await expect(refreshSession()).resolves.toMatchObject({ status: "error", user: guest });
  });

  it("creates one guest for parallel actions, and none when there is a user", async () => {
    call.mockResolvedValue({ user: guest });
    const [first, second] = await Promise.all([ensureSession(), ensureSession()]);
    expect(first).toBe(second);
    await ensureSession();
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith("/auth/guest", { method: "POST" });
  });

  it("can try again after a refused guest", async () => {
    call.mockRejectedValueOnce(new ApiError({ status: 429, code: "rate_limited", message: "Wait" }));
    await expect(ensureSession()).rejects.toMatchObject({ status: 429 });
    call.mockResolvedValueOnce({ user: guest });
    await expect(ensureSession()).resolves.toEqual(guest);
  });

  it("does not let an old answer undo a sign-in", async () => {
    let answer: (value: unknown) => void = () => {};
    call.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const pending = refreshSession();
    setSessionUser({ ...guest, kind: "member" });
    answer({ user: null, demo: true, legal, serverTime: guest.createdAt });
    await pending;
    expect(getSession().user?.kind).toBe("member");
  });
});
