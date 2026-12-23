import { describe, expect, it } from 'vitest';
import { toggleSeat } from '../src/domain/selection';

const open = () => true;

describe('selecting seats one at a time', () => {
  it('adds a single seat for each pick', () => {
    expect(toggleSeat([], 40, open, 6)).toEqual([40]);
    expect(toggleSeat([40], 12, open, 6)).toEqual([12, 40]);
  });

  it('never brings neighbours along', () => {
    expect(toggleSeat([40], 43, open, 6)).toEqual([40, 43]);
  });

  it('keeps seats in seating order, whatever order they were picked in', () => {
    let seats: number[] = [];
    for (const seat of [90, 7, 55]) seats = toggleSeat(seats, seat, open, 6) as number[];
    expect(seats).toEqual([7, 55, 90]);
  });

  it('takes a seat out when it is picked again', () => {
    expect(toggleSeat([7, 55, 90], 55, open, 6)).toEqual([7, 90]);
    expect(toggleSeat([7], 7, open, 6)).toEqual([]);
  });

  it('refuses a seat once the order is full', () => {
    expect(toggleSeat([1, 2, 3, 4, 5, 6], 9, open, 6)).toBe('full');
    expect(toggleSeat([1, 2, 3, 4], 9, open, 4)).toBe('full');
    expect(toggleSeat([1, 2, 3], 9, open, 4)).toEqual([1, 2, 3, 9]);
  });

  it('still lets go of a seat when the order is full', () => {
    expect(toggleSeat([1, 2, 3, 4, 5, 6], 3, open, 6)).toEqual([1, 2, 4, 5, 6]);
    expect(toggleSeat([1, 2], 2, open, 0)).toEqual([1]);
  });

  it('shows a seat that is already taken on its own', () => {
    const taken = (seat: number) => seat !== 30;
    expect(toggleSeat([], 30, taken, 6)).toEqual([30]);
    expect(toggleSeat([30], 30, taken, 6)).toEqual([]);
  });

  it('does not mix a taken seat into a selection', () => {
    const taken = (seat: number) => seat !== 30;
    expect(toggleSeat([8, 9], 30, taken, 6)).toBe('apart');
  });

  it('drops a seat that was taken meanwhile when another is added', () => {
    const taken = (seat: number) => seat !== 30;
    expect(toggleSeat([30], 8, taken, 6)).toEqual([8]);
    expect(toggleSeat([8, 30], 9, taken, 6)).toEqual([8, 9]);
  });

  it('leaves the given selection untouched', () => {
    const before = [5, 9];
    toggleSeat(before, 1, open, 6);
    toggleSeat(before, 9, open, 6);
    expect(before).toEqual([5, 9]);
  });
});
