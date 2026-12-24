import { describe, expect, it } from 'vitest';
import { Steps, type Step, type StepHistory } from '../src/ui/steps';

const stadium: Step = { mode: 'stadium', block: -1, group: [], seat: -1, near: false };
const block: Step = { mode: 'block', block: 4, group: [], seat: -1, near: false };
const selected: Step = { mode: 'block', block: 4, group: [40, 41], seat: 40, near: true };
const seat: Step = { mode: 'seat', block: 4, group: [40, 41], seat: 40, near: false };

/** A browser session: `back()` is the visitor's back button. */
class FakeSession implements StepHistory {
  entries: unknown[] = [null];
  at = 0;
  steps?: Steps;
  private queue: (() => void)[] = [];

  get state(): unknown {
    return this.entries[this.at];
  }
  pushState(state: unknown): void {
    this.entries = [...this.entries.slice(0, this.at + 1), state];
    this.at++;
  }
  replaceState(state: unknown): void {
    this.entries[this.at] = state;
  }
  go(delta = 0): void {
    this.queue.push(() => {
      this.at += delta;
      this.steps?.popped(this.state);
    });
  }
  settle(): void {
    while (this.queue.length > 0) this.queue.shift()?.();
  }
  back(): void {
    this.go(-1);
    this.settle();
  }
}

function open(session = new FakeSession(), valid = true) {
  const restored: Step[] = [];
  const steps: Steps = new Steps(
    session,
    () => valid,
    (step) => {
      restored.push(step);
      steps.track(step);
    },
  );
  session.steps = steps;
  steps.start();
  return { session, steps, restored };
}

describe('step history', () => {
  it('goes back from the view to the seat, its block and the stadium', () => {
    const { session, steps, restored } = open();
    for (const step of [block, selected, seat]) steps.track(step);
    for (let i = 0; i < 3; i++) session.back();
    expect(restored).toEqual([selected, block, stadium]);
    expect(session.at).toBe(0);
  });

  it('goes back to the seat the visitor moved to, not to the one they came from', () => {
    const { session, steps, restored } = open();
    for (const step of [block, selected, seat]) steps.track(step);
    steps.track({ ...seat, block: 5, group: [60], seat: 60 });
    session.back();
    session.back();
    expect(restored).toEqual([
      { mode: 'block', block: 5, group: [60], seat: 60, near: true },
      { mode: 'block', block: 5, group: [], seat: -1, near: false },
    ]);
  });

  it('passes through the block when a seat was opened from the overview', () => {
    const { session, steps, restored } = open();
    steps.track(seat);
    session.back();
    expect(restored).toEqual([selected]);
  });

  it('drops entries when going back with the on-screen button', () => {
    const { session, steps, restored } = open();
    for (const step of [block, seat, selected]) steps.track(step);
    session.settle();
    expect(session.at).toBe(2);
    expect(session.state).toEqual(selected);
    session.back();
    expect(restored).toEqual([block]);
  });

  it('keeps up when steps change before the browser has gone back', () => {
    const { session, steps } = open();
    for (const step of [seat, selected, stadium]) steps.track(step);
    session.settle();
    expect(session.at).toBe(0);
    steps.track(seat);
    steps.track(stadium);
    steps.track(block);
    session.settle();
    expect(session.at).toBe(1);
    expect(session.state).toEqual(block);
  });

  it('returns to the same step after a reload', () => {
    const { session, steps } = open();
    steps.track(seat);
    const after = open(session);
    expect(after.restored).toEqual([seat]);
    session.back();
    expect(after.restored[1]).toEqual(selected);
  });

  it('opens the stadium when the saved step is unusable', () => {
    const { session, steps } = open();
    steps.track(seat);
    expect(open(session, false).restored).toEqual([]);
    const broken = new FakeSession();
    broken.entries = [{ mode: 'seat', group: 'x' }];
    expect(open(broken).restored).toEqual([]);
  });
});
