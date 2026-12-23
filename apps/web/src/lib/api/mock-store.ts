/**
 * Storage shared by every feature's mock.ts (mock mode only), so that a booking made
 * through one feature shows up in another. Collections hold the contract's own types.
 */
export const mockKeys = {
  /** SessionInfo["user"] of the pretend visitor, or null. */
  user: "user",
  /** TicketOrder[] */
  ticketOrders: "ticket-orders",
  /** PitchBooking[] */
  pitchBookings: "pitch-bookings",
} as const;

const prefix = "mq-mock:";
const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function mockRead<T>(key: string, fallback: T): T {
  const raw = storage()?.getItem(prefix + key) ?? memory.get(key) ?? null;
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mockWrite<T>(key: string, value: T): void {
  const raw = JSON.stringify(value);
  memory.set(key, raw);
  try {
    storage()?.setItem(prefix + key, raw);
  } catch {
    // Private mode or a full quota: the in-memory copy still serves this tab.
  }
}

export function mockClear(): void {
  memory.clear();
  const store = storage();
  if (!store) return;
  for (const key of Object.keys(store)) if (key.startsWith(prefix)) store.removeItem(key);
}

/** Network-like latency, so loading states are visible while building against mocks. */
export function mockDelay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
