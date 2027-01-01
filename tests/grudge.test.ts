import { describe, expect, it } from "vitest";
import { GameState, GRUDGE_CAP, GRUDGE_LEVELS, GRUDGE_PER_DEATH } from "../src/engine.js";
import { getItem, qualityOdds } from "../src/gear.js";
import { mulberry32 } from "../src/rng.js";
import { buildLootOddsHTML } from "../src/ui/html.js";

/** A hero on their deepest floor of this run. */
function stuckOn(floor: number, rng = mulberry32(1)): GameState {
  const gs = new GameState("Hero", "fighter", rng);
  gs.dungeonLevel = floor;
  gs.highestLevel = floor;
  return gs;
}

/** The party falls on a floor, wherever it had got to. */
function fallOn(gs: GameState, floor: number): void {
  gs.dungeonLevel = floor;
  gs.onPlayerDeath();
}

describe("the grudge", () => {
  it("is nothing before a death", () => {
    expect(stuckOn(23).grudgeChance()).toBe(0);
  });

  it("grows with each death on the deepest floor, up to the cap", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    expect(gs.grudgeChance()).toBeCloseTo(GRUDGE_PER_DEATH, 12);
    fallOn(gs, 23);
    expect(gs.grudgeChance()).toBeCloseTo(2 * GRUDGE_PER_DEATH, 12);
    for (let i = 0; i < 20; i++) fallOn(gs, 23);
    expect(gs.grudgeChance()).toBe(GRUDGE_CAP);
  });

  it("a death on the climb back neither adds to it nor clears it", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    fallOn(gs, 20);
    expect(gs.grudgeChance()).toBeCloseTo(GRUDGE_PER_DEATH, 12);
  });

  it("clears when the party gets past the floor, and says so", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    gs.dungeonLevel = 23;
    gs.enemy.isBoss = true;
    gs.onEnemyDeath();
    expect(gs.highestLevel).toBe(24);
    expect(gs.grudgeChance()).toBe(0);
    expect(gs.log.join("\n")).toMatch(/grudge against floor 23 is settled/);
  });

  it("holds while bosses on easier floors fall", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    gs.dungeonLevel = 20;
    gs.enemy.isBoss = true;
    gs.onEnemyDeath();
    expect(gs.grudgeChance()).toBeCloseTo(GRUDGE_PER_DEATH, 12);
  });

  it("says what it does when the party falls", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    expect(gs.log.join("\n")).toMatch(/Grudge against floor 23: 3% of drops roll 4 floors deeper until its boss falls/);
  });

  it("survives a save", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    fallOn(gs, 23);
    expect(GameState.fromDict(JSON.parse(gs.saveJson())).grudgeChance()).toBeCloseTo(2 * GRUDGE_PER_DEATH, 12);
  });

  it("is in the odds the player is shown", () => {
    const gs = stuckOn(23);
    fallOn(gs, 23);
    fallOn(gs, 23);
    const odds = gs.lootOdds();
    expect(odds.grudge_chance).toBeCloseTo(0.06, 12);
    expect(odds.quality_boost_chance).toBe(0);
    const expected = qualityOdds(gs.dungeonLevel, 0.06, GRUDGE_LEVELS);
    Object.values(odds.quality).forEach((p, i) => expect(p).toBeCloseTo(expected[i], 12));
    expect(buildLootOddsHTML(odds, gs.dungeonLevel)).toMatch(/6%.*4 floors deeper.*floor 23/);
    expect(buildLootOddsHTML(stuckOn(23).lootOdds(), 23)).not.toMatch(/grudge/i);
  });

  it("is what a drop really rolls on", () => {
    // Two low rolls: the enemy drops something, and the grudge's 3% comes up. Then middling ones.
    let low = 0;
    const gs = stuckOn(23, () => (low-- > 0 ? 0.02 : 0.5));
    fallOn(gs, 23);
    gs.dungeonLevel = 10;
    gs.enemy.isElite = false;
    low = 2;
    gs.onEnemyDeath();
    const middling = () => 0.5;
    const deeper = getItem(undefined, 10 + GRUDGE_LEVELS, middling);
    expect(deeper.quality).not.toBe(getItem(undefined, 10, middling).quality);
    expect(gs.lootPool.at(-1)!.quality).toBe(deeper.quality);
  });

  it("sits beside the constellation bonus: the shown odds still add up, and match what drops", () => {
    const gs = stuckOn(23, mulberry32(7));
    for (let i = 0; i < 5; i++) fallOn(gs, 23);
    const bonuses = { ...(gs as unknown as { constellationBonuses: object }).constellationBonuses, lootQualityBonus: 20 };
    Object.defineProperty(gs, "constellationBonuses", { get: () => bonuses });
    gs.dungeonLevel = 10;
    const odds = gs.lootOdds();
    expect(odds.quality_boost_chance).toBeCloseTo(0.2, 12);
    expect(odds.grudge_chance).toBeCloseTo(GRUDGE_CAP, 12);
    expect(Object.values(odds.quality).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    const N = 40_000, rng = mulberry32(8);
    const roll = gs as unknown as { rollDeeperLevels(): number };
    const seen: Record<string, number> = {};
    for (let i = 0; i < N; i++) {
      const q = getItem(undefined, 10 + roll.rollDeeperLevels(), rng).quality;
      seen[q] = (seen[q] ?? 0) + 1;
    }
    for (const [q, p] of Object.entries(odds.quality)) expect((seen[q] ?? 0) / N).toBeCloseTo(p, 1.5);
  });
});
