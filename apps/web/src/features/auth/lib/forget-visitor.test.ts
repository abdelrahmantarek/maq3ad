import { beforeEach, expect, it, vi } from "vitest";
import { writeDraft } from "@/features/pitches/domain/draft";
import { writePendingHint } from "@/features/schedule/lib/pending-hint";
import { requestIdFor } from "@/features/tickets/domain/intent";
import { getDraft, setDraft } from "@/lib/contact-draft";
import { getSession, resetSession, setSessionUser, type User } from "@/lib/session-store";
import { authApi } from "../api";
import { signOut } from "./sign-out";

vi.mock("../api", () => ({ authApi: { logout: vi.fn() } }));

const kept = new Map<string, string>();
const storage = {
  get length() {
    return kept.size;
  },
  key: (index: number) => [...kept.keys()][index] ?? null,
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => void kept.set(key, value),
  removeItem: (key: string) => void kept.delete(key),
};
const member = { id: "member-1", kind: "member", name: "Demo Visitor" } as User;

beforeEach(async () => {
  vi.stubGlobal("window", { sessionStorage: storage });
  vi.stubGlobal("sessionStorage", storage);
  kept.clear();
  resetSession();
  setSessionUser(member);
  // Through the features' own functions, so that a renamed key cannot slip past.
  setDraft({ name: "Demo Visitor", phone: "+201000000000" });
  writeDraft("booking-1", { players: 8, note: "Two balls" });
  writeDraft("booking-2", { players: null, note: "Late" });
  writePendingHint(1_800_000_000_000);
  await requestIdFor(["match-1", "Demo Visitor"]);
  kept.set("another-app", "stays");
});

it("signing out erases every draft of the tab, and nothing that is not the site's", async () => {
  expect(kept.size).toBe(6);
  vi.mocked(authApi.logout).mockResolvedValue(undefined);
  await signOut();
  expect([...kept.keys()]).toEqual(["another-app"]);
  expect(getDraft()).toBeNull();
  expect(getSession().user).toBeNull();
});

it("keeps everything while the server has not let the visitor out", async () => {
  vi.mocked(authApi.logout).mockRejectedValue(new Error("offline"));
  await expect(signOut()).rejects.toThrow("offline");
  expect(kept.size).toBe(6);
  expect(getDraft()?.name).toBe("Demo Visitor");
  expect(getSession().user).toBe(member);
});
