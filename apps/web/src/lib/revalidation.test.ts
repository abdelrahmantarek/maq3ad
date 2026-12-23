import { describe, expect, it, vi } from "vitest";
import { answerRevalidation } from "./revalidation";

const secret = "a-secret-for-tests-only-0123456789";

type Sent = { authorization?: string; configured?: string | null };

async function send(body: unknown, { authorization = `Bearer ${secret}`, configured = secret }: Sent = {}) {
  const clear = vi.fn();
  const request = new Request("http://localhost/internal/revalidate", {
    method: "POST",
    headers: authorization ? { authorization } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = await answerRevalidation(request, configured ?? undefined, clear);
  return { status: response.status, cache: response.headers.get("Cache-Control"), cleared: clear.mock.calls.flat() };
}

describe("answerRevalidation", () => {
  it("clears each tag once", async () => {
    const tags = ["pitches", "matches", "match:north-v-south-2", "pitch:p1", "pitches"];
    expect(await send({ tags })).toEqual({
      status: 204,
      cache: "no-store",
      cleared: ["pitches", "matches", "match:north-v-south-2", "pitch:p1"],
    });
  });

  it("does not exist while no secret is configured", async () => {
    expect(await send({ tags: ["pitches"] }, { configured: null })).toMatchObject({ status: 404, cleared: [] });
  });

  it.each(["", "Bearer", "Bearer ", `Bearer ${secret}x`, `Bearer ${secret.slice(1)}`, `Basic ${secret}`, secret])(
    "turns away a sender that says %j",
    async (authorization) => {
      expect(await send({ tags: ["pitches"] }, { authorization })).toMatchObject({ status: 401, cleared: [] });
    },
  );

  it("does not tell a stranger whether the message was well formed", async () => {
    expect(await send("not json", { authorization: "Bearer wrong" })).toMatchObject({ status: 401 });
  });

  it.each([
    "not json",
    "null",
    {},
    { tags: "pitches" },
    { tags: [] },
    { tags: [1] },
    { tags: ["users"] },
    { tags: ["match:"] },
    { tags: ["match:North"] },
    { tags: ["match:a/b"] },
    { tags: ["pitches\n"] },
    { tags: [`match:${"a".repeat(121)}`] },
    { tags: ["pitches", "_N_T_/layout"] },
    { tags: Array.from({ length: 21 }, (_, i) => `match:m-${i}`) },
  ])("refuses %j and clears nothing", async (body) => {
    expect(await send(body)).toMatchObject({ status: 400, cleared: [] });
  });
});
