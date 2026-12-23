import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** The cache tags the API may clear: the ones public data is stored under. */
const tag = /^(?:pitches|matches|(?:pitch|match):[a-z0-9-]{1,120})$/;
const message = z.object({ tags: z.array(z.string().regex(tag)).min(1).max(20) });

/** Compares digests, so neither the time taken nor the length says how close a guess was. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

function answer(status: number, headers?: Record<string, string>): Response {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/**
 * Answers the API's "this changed" message. Without a secret in the environment the address
 * does not exist; the body is read only after the sender has shown the right one.
 */
export async function answerRevalidation(
  request: Request,
  secret: string | undefined,
  clear: (tag: string) => void,
): Promise<Response> {
  if (!secret) return answer(404);
  const given = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!given || !sameSecret(given, secret)) return answer(401, { "WWW-Authenticate": "Bearer" });

  const body = message.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer(400);
  for (const name of new Set(body.data.tags)) clear(name);
  return answer(204);
}
