import { describe, expect, it } from 'vitest';
import { decodeSeats, encodeSeats } from '../src/domain/bitset';

describe('seat bitset', () => {
  it('puts seat i in bit i & 7 of byte i >> 3, lowest bit first', () => {
    // Seats 0, 3 and 9: 0b00001001, 0b00000010.
    expect([...atob(encodeSeats((i) => [0, 3, 9].includes(i), 12))].map((c) => c.charCodeAt(0))).toEqual([9, 2]);
    expect([...decodeSeats(btoa('\x09\x02'), 12)]).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0]);
  });

  it('survives the way there and back for a whole stadium', () => {
    const taken = (i: number) => (i * 7919) % 5 === 0;
    const back = decodeSeats(encodeSeats(taken, 42_001), 42_001);
    expect(back.length).toBe(42_001);
    expect(back.every((bit, i) => Boolean(bit) === taken(i))).toBe(true);
  });

  it('refuses a map of another stadium', () => {
    expect(() => decodeSeats(encodeSeats(() => false, 800), 1600)).toThrow();
  });
});
