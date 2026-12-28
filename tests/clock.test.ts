import { describe, expect, it } from "vitest";
import { GameClock, MAX_CATCH_UP_MS, STEP_MS } from "../src/clock.js";

describe("GameClock", () => {
  it("runs one step per timer when timers are on time", () => {
    const clock = new GameClock(1000);
    expect(clock.advance(1100)).toEqual({ steps: 1, awayMs: 0 });
    expect(clock.advance(1200)).toEqual({ steps: 1, awayMs: 0 });
  });

  it("runs every missed step when a hidden tab fires once a minute", () => {
    expect(new GameClock(0).advance(60_000)).toEqual({ steps: 600, awayMs: 0 });
  });

  it("loses no time to timers that fire early or late", () => {
    const clock = new GameClock(0);
    let now = 0, steps = 0;
    for (let i = 0; i < 1000; i++) {
      now += [97, 104, 131, 99][i % 4];
      steps += clock.advance(now).steps;
    }
    expect(Math.abs(steps * STEP_MS - now)).toBeLessThanOrEqual(STEP_MS / 2);
  });

  it("treats the time beyond the cap as time away", () => {
    const clock = new GameClock(0);
    expect(clock.advance(MAX_CATCH_UP_MS + 7_000)).toEqual({ steps: MAX_CATCH_UP_MS / STEP_MS, awayMs: 7_000 });
    expect(clock.advance(MAX_CATCH_UP_MS + 7_100)).toEqual({ steps: 1, awayMs: 0 });
  });

  it("keeps running when the system clock is set back", () => {
    const clock = new GameClock(1_000_000);
    expect(clock.advance(5_000)).toEqual({ steps: 0, awayMs: 0 });
    expect(clock.advance(5_100)).toEqual({ steps: 1, awayMs: 0 });
  });
});
