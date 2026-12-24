import type { ViewMode } from '../scene/StadiumScene';

/** Where the visitor is: the whole stadium, a block, or seats in it. */
export interface Step {
  mode: ViewMode;
  block: number;
  group: number[];
  seat: number;
}

export type StepHistory = Pick<History, 'state' | 'pushState' | 'replaceState' | 'go'>;

const DEPTH: Record<ViewMode, number> = { stadium: 0, block: 1, seat: 2 };
const OVERVIEW: Step = { mode: 'stadium', block: -1, group: [], seat: -1 };

/**
 * Mirrors the steps in the browser history, one entry per level, so that the
 * phone's own back button goes from a seat to its block to the stadium instead
 * of leaving the site.
 */
export class Steps {
  private depth = 0;
  private current = OVERVIEW;
  /** Waiting for the browser to drop entries that are no longer needed. */
  private trimming = false;
  private readonly history: StepHistory;
  private readonly valid: (step: Step) => boolean;
  private readonly restore: (step: Step) => void;

  constructor(history: StepHistory, valid: (step: Step) => boolean, restore: (step: Step) => void) {
    this.history = history;
    this.valid = valid;
    this.restore = restore;
  }

  /** Returns to where the page was when it is reloaded. */
  start(): void {
    const step = this.read(this.history.state);
    this.depth = DEPTH[step.mode];
    if (this.depth > 0) this.restore(step);
    else this.track(step);
  }

  track(step: Step): void {
    this.current = step;
    if (this.trimming) return;
    const target = DEPTH[step.mode];
    if (target < this.depth) {
      this.trimming = true;
      this.history.go(target - this.depth);
      this.depth = target;
      return;
    }
    while (this.depth < target) {
      this.depth++;
      this.history.pushState({ ...step, mode: this.depth === 1 ? 'block' : 'seat' }, '');
    }
    this.history.replaceState(step, '');
  }

  /** Handles `popstate`. */
  popped(state: unknown): void {
    if (this.trimming) {
      this.trimming = false;
      this.track(this.current);
      return;
    }
    const step = this.read(state);
    this.depth = DEPTH[step.mode];
    this.restore(step);
  }

  private read(state: unknown): Step {
    const s = state as Partial<Step> | null;
    const complete =
      s !== null &&
      typeof s === 'object' &&
      (s.mode === 'block' || s.mode === 'seat') &&
      Number.isInteger(s.block) &&
      Number.isInteger(s.seat) &&
      Array.isArray(s.group) &&
      s.group.every(Number.isInteger);
    return complete && this.valid(s as Step) ? (s as Step) : OVERVIEW;
  }
}
