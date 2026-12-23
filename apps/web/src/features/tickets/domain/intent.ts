import { newRequestId } from "@/lib/api";

/**
 * The id an order is requested with. It stays the same for the same wish (these seats, this
 * contact) through a second press, a lost answer or a reload, so the server can tell a
 * repeat from a new order. Kept for this tab only; it says nothing about the visitor.
 */
const key = "mq:ticket-order-request";

type Intent = { wish: string; requestId: string };

/** A short fingerprint: the wish itself has a phone number in it and is not stored. */
async function fingerprint(wish: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(wish));
  const text = (hash: Iterable<number>) => [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  // Without HTTPS (a phone on the local network) there is no subtle crypto.
  if (!globalThis.crypto?.subtle) return String(bytes.reduce((sum, byte) => (sum * 31 + byte) >>> 0, 7));
  return text(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).slice(0, 24);
}

function read(): Intent | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null") as Intent | null;
  } catch {
    return null;
  }
}

/** The id for this wish: the one used before if it was asked before. */
export async function requestIdFor(wish: unknown): Promise<string> {
  const print = await fingerprint(wish);
  const known = read();
  if (known?.wish === print) return known.requestId;
  const intent: Intent = { wish: print, requestId: newRequestId() };
  try {
    sessionStorage.setItem(key, JSON.stringify(intent));
  } catch {
    // Storage is blocked: a reload then starts a new request, and the server has the last word.
  }
  return intent.requestId;
}

/** The wish came true or fell through; asking again would be a new one. */
export function forgetRequest(): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Nothing was stored then.
  }
}
