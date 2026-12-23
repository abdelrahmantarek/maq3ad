import { describe, expect, it } from 'vitest';
import { BasketStore } from '../src/data/basketStore';
import type { KeyValueStore } from '../src/data/bookingRepository';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('BasketStore', () => {
  it('restores what was saved', () => {
    const store = memoryStore();
    new BasketStore(store).save(['101-1-1', '101-1-2']);
    expect(new BasketStore(store).load()).toEqual(['101-1-1', '101-1-2']);
  });

  it('clears the entry when the basket is emptied', () => {
    const store = memoryStore();
    const basket = new BasketStore(store, 'k');
    basket.save(['101-1-1']);
    basket.save([]);
    expect(store.getItem('k')).toBeNull();
  });

  it('ignores corrupted, foreign and repeated entries', () => {
    expect(new BasketStore(memoryStore({ k: '{oops' }), 'k').load()).toEqual([]);
    expect(new BasketStore(memoryStore({ k: '{"a":1}' }), 'k').load()).toEqual([]);
    expect(new BasketStore(memoryStore({ k: '["a",3,null,"a"]' }), 'k').load()).toEqual(['a']);
  });

  it('survives blocked storage', () => {
    const blocked: KeyValueStore = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    const basket = new BasketStore(blocked);
    expect(() => basket.save(['x'])).not.toThrow();
    expect(basket.load()).toEqual([]);
    expect(new BasketStore(null).load()).toEqual([]);
  });
});
