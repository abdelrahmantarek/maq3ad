import type { ViewMode } from '../scene/StadiumScene';

/** Where the visitor is: the whole stadium, a block, close to its seats, or in one of them. */
export interface Step {
  mode: ViewMode;
  block: number;
  group: number[];
  seat: number;
  /** In a block: close to its seats, or with some of them selected. */
  near: boolean;
}

export type StepHistory = Pick<History, 'state' | 'pushState' | 'replaceState' | 'go'>;

const OVERVIEW: Step = { mode: 'stadium', block: -1, group: [], seat: -1, near: false };

const depthOf = ({ mode, near }: Step): number => (mode === 'stadium' ? 0 : mode === 'seat' ? 3 : near ? 2 : 1);

/** The step a visitor passes through on the way to a deeper one. */
function passing(step: Step, depth: number): Step {
  if (depth <= 0) return OVERVIEW;
  if (depth === 1) return { mode: 'block', block: step.block, group: [], seat: -1, near: false };
  return depth === 2 ? { ...step, mode: 'block', near: true } : step;
}

/**
 * Mirrors the steps in the browser history, one entry per level, so that the way back, the
 * phone's own and the one in the site's top bar, goes from the view to the seat, its block and
 * the stadium before it leaves the page.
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
    this.depth = depthOf(step);
    if (this.depth > 0) this.restore(step);
    else this.track(step);
  }

  track(step: Step): void {
    this.current = step;
    if (this.trimming) return;
    const target = depthOf(step);
    if (target < this.depth) {
      this.trimming = true;
      this.history.go(target - this.depth);
      this.depth = target;
      return;
    }
    while (this.depth < target) this.history.pushState(passing(step, ++this.depth), '');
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
    const depth = depthOf(step);
    // On the way back it is the step around the present one: the visitor may have moved to
    // other seats since that entry was written.
    const back = depth < this.depth;
    this.depth = depth;
    this.restore(back ? passing(this.current, depth) : step);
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
    if (!complete) return OVERVIEW;
    const step = { ...(s as Step), near: s.near === true };
    return this.valid(step) ? step : OVERVIEW;
  }
}
