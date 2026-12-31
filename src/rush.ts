import type { Enemy } from "./dungeon.js";

/** Boss rush (#19): bosses back to back, on the side of the normal run. */

/** Dungeon 3 and on (dungeonIndex is 0 for the first dungeon). */
export const RUSH_UNLOCK_DUNGEON_INDEX = 2;
/** Returns to Town needed, ever. */
export const RUSH_UNLOCK_PRESTIGES = 3;
/** The first rush boss stands this many floors above the run's deepest. */
export const RUSH_START_BELOW = 10;
/** Bosses in one rush per renown point. */
export const RUSH_BOSSES_PER_RENOWN = 5;
/**
 * A run's rushes pay at most one renown for every this many that Return to Town
 * would pay, so climbing stays the way to earn it.
 */
export const RUSH_RENOWN_SHARE = 4;
/** Closed or asleep for longer than this, a rush is over. */
export const RUSH_AWAY_LIMIT_MS = 120_000;

/** A rush in progress. The boss being fought is the state's `enemy`. */
export interface RushState {
  /** Floor of the first boss. */
  start: number;
  /** Bosses beaten so far. */
  bosses: number;
  /** Renown, gear and runes won so far. */
  renown: number;
  items: number;
  runes: number;
  /** The normal run, as it was left. */
  held: {
    enemy: Enemy;
    encounterTime: number;
    /** Each hero's HP as a fraction of their max. */
    health: number[];
    effects: Record<string, number>;
    cooldowns: Record<string, number>;
    lastStandUsed: boolean;
  };
}

/** A rush as saved: the run's own enemy stays in the save's `enemy`, so older versions read the run intact. */
export interface RushDict extends Omit<RushState, "held"> {
  boss: Enemy;
  held: Omit<RushState["held"], "enemy">;
}

/** The longest rush: how many bosses, and where it got to. */
export interface RushBest { bosses: number; floor: number; dungeon: number }

/** A whole number from a save, which may be anyone's file. */
export function count(v: unknown, max = 1_000_000): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
}

function counts(v: unknown): Record<string, number> {
  if (!v || typeof v !== "object") return {};
  return Object.fromEntries(Object.entries(v).slice(0, 20).map(([k, n]) => [k, count(n, 10_000)]).filter(([, n]) => n));
}

/** Reads a saved rush; null if there isn't one or it makes no sense. */
export function readRush(raw: unknown, runEnemy: Enemy): { rush: RushState; boss: Enemy } | null {
  const d = raw as Partial<RushDict> | null | undefined;
  const b = d?.boss;
  const sound = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0;
  if (!d || !b || !d.held || typeof b.name !== "string" || !Array.isArray(d.held.health)) return null;
  if (![b.level, b.hp, b.max_hp, b.attack_dps].every(sound) || !(b.hp > 0) || !(b.max_hp > 0)) return null;
  const start = count(d.start, 100_000);
  if (start < 1) return null;
  return {
    boss: {
      name: b.name.slice(0, 120), level: count(b.level, 100_000), hp: b.hp, max_hp: b.max_hp,
      attack_dps: b.attack_dps, xp_reward: 0, gold_reward: 0, isBoss: true,
    },
    rush: {
      start,
      bosses: count(d.bosses, 100_000),
      renown: count(d.renown),
      items: count(d.items),
      runes: count(d.runes),
      held: {
        enemy: runEnemy,
        encounterTime: count(d.held.encounterTime),
        health: d.held.health.slice(0, 6).map((h) => (sound(h) ? Math.min(1, h) : 1)),
        effects: counts(d.held.effects),
        cooldowns: counts(d.held.cooldowns),
        lastStandUsed: d.held.lastStandUsed === true,
      },
    },
  };
}
