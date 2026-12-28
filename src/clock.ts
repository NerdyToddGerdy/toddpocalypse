/**
 * How much game time to run, measured from the wall clock.
 *
 * Browsers slow a hidden tab's timers to once a second, then as far as once a
 * minute, so a timer firing says nothing about how much time has passed.
 * Pure: the caller passes the time in and runs the steps.
 */

/** One simulation step. */
export const STEP_MS = 100;

/**
 * The longest gap the party fights through. Throttled timers never leave gaps
 * this long; a sleeping computer or a frozen tab does, and that counts as time
 * away, when the party doesn't fight.
 */
export const MAX_CATCH_UP_MS = 5 * 60_000;

/** What to run now: simulation steps, plus any time beyond the catch-up cap. */
export interface Elapsed { steps: number; awayMs: number }

export class GameClock {
  /** The moment the simulation has reached. */
  private reached: number;

  constructor(now: number) { this.reached = now; }

  /** Time passed since the last call. Rounded to whole steps; the remainder carries over. */
  advance(now: number): Elapsed {
    const elapsed = now - this.reached;
    // The system clock was set back: carry on from the new time.
    if (elapsed < -STEP_MS) { this.reached = now; return { steps: 0, awayMs: 0 }; }
    if (elapsed > MAX_CATCH_UP_MS) {
      this.reached = now;
      return { steps: MAX_CATCH_UP_MS / STEP_MS, awayMs: elapsed - MAX_CATCH_UP_MS };
    }
    const steps = Math.max(0, Math.round(elapsed / STEP_MS));
    this.reached += steps * STEP_MS;
    return { steps, awayMs: 0 };
  }
}
