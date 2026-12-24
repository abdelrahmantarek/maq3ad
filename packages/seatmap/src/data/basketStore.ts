import type { KeyValueStore } from './bookingRepository';

/**
 * Keeps the basket across page reloads. It only remembers seat ids: whether
 * each seat is still free is for the caller to check when restoring.
 */
export class BasketStore {
  private readonly store: KeyValueStore | null;
  private readonly key: string;

  constructor(store: KeyValueStore | null, key = 'maq3ad.basket.v1') {
    this.store = store;
    this.key = key;
  }

  load(): string[] {
    try {
      const parsed: unknown = JSON.parse(this.store?.getItem(this.key) ?? '[]');
      if (!Array.isArray(parsed)) return [];
      return [...new Set(parsed.filter((id): id is string => typeof id === 'string'))];
    } catch {
      return [];
    }
  }

  save(seatIds: string[]): void {
    try {
      if (seatIds.length === 0) this.store?.removeItem(this.key);
      else this.store?.setItem(this.key, JSON.stringify(seatIds));
    } catch {
      // Storage full or blocked: the basket still works until the page closes.
    }
  }
}
