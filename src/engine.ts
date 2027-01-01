import { defaultRng, newId, type RNG } from "./rng.js";
import { Character, type Rune } from "./character.js";
import { getConstellationBonuses, CONSTELLATION_NODE_DEFS, type ConstellationBonuses } from "./constellations.js";
export { CONSTELLATION_NODE_DEFS };
import {
  RUSH_AWAY_LIMIT_MS, RUSH_BOSSES_PER_RENOWN, RUSH_RENOWN_SHARE, RUSH_START_BELOW, RUSH_UNLOCK_DUNGEON_INDEX,
  count, readRush, type RushBest, type RushDict, type RushState,
} from "./rush.js";
export * from "./rush.js";
export type { ConstellationBonuses };
import { Party } from "./party.js";
import { GearItem, getItem, getSetItem, SET_DEFS, gearPower, QUAL, SLOTS, autoSellThreshold, qualityOdds, enchantLabel, rollEnchant, type GearItemDict, type Slot } from "./gear.js";
import { generateEnemy, generateBoss, generateEliteEnemy, bossGoldReward, ENEMY_NOUNS, ELITE_HP_MULT, ELITE_ATTACK_MULT, ELITE_REWARD_MULT, type Enemy, type EnemyDict } from "./dungeon.js";
import { ARTIFACT_DEFS, ARTIFACT_DROP_POOL, LEGACY_UPGRADED_MAP, artifactUpgradeCost, artifactSellValue, artifactFuelValue, artifactStatLabel, type ArtifactEffectId, type ArtifactInstance } from "./artifacts.js";
export { ARTIFACT_DEFS, ARTIFACT_DROP_POOL, artifactUpgradeCost, artifactSellValue, artifactFuelValue, artifactStatLabel };
export type { ArtifactInstance };

export { ELITE_HP_MULT, ELITE_ATTACK_MULT, ELITE_REWARD_MULT };
import { COMPANION_NAMES, SKILL_DEFS } from "./data/classes.js";
import {
  CONSUMABLE_DEFS, GUILD_HALL_COSTS, GUILD_HALL_DUNGEON_REQ, GUILD_HALL_PREREQS, PRESTIGE_DUNGEON_REQ, PRESTIGE_SHOP_COSTS,
  RUNE_DEFS, RUNE_SELL_VALUES, RUNE_TIER_UP, SCALING_PRESTIGE_UPGRADES, STASH_SIZES, STASH_TIER_COSTS, UPGRADE_BASES, UPGRADE_EFFECTS,
  type ConsumableDef, type ConsumableId,
} from "./data/town.js";
import { AVATAR_DEFS, BORDER_DEFS, LEGACY_UNLOCKS, THEME_UNLOCKS } from "./data/cosmetics.js";
export {
  AVATAR_DEFS, BORDER_DEFS, COMPANION_NAMES, CONSUMABLE_DEFS, GUILD_HALL_COSTS, GUILD_HALL_DUNGEON_REQ, GUILD_HALL_PREREQS,
  LEGACY_UNLOCKS, PRESTIGE_DUNGEON_REQ, PRESTIGE_SHOP_COSTS, RUNE_DEFS, RUNE_SELL_VALUES, SKILL_DEFS, STASH_SIZES,
  STASH_TIER_COSTS, THEME_UNLOCKS, UPGRADE_BASES, UPGRADE_EFFECTS,
};
export type { ConsumableDef, ConsumableId };

export const ELITE_SPAWN_CHANCE = 0.15;

/** Formats a number with commas below 10,000 and shorthand (k/m/b) above. */
const NUMBER_UNITS: [number, string][] = [
  [1e18, "qi"], [1e15, "qa"], [1e12, "t"], [1e9, "b"], [1e6, "m"], [1e3, "k"],
];

/** A gold amount: "500g", "1,500g", "40k g" — the space keeps "40kg" from reading as kilograms. */
export function formatGold(n: number): string {
  const s = formatNumber(n);
  return /\d$/.test(s) ? `${s}g` : `${s}\u00A0g`;
}

export function formatNumber(n: number): string {
  const v = Math.floor(n);
  if (v < 10_000) return v.toLocaleString("en-US");
  for (const [size, suffix] of NUMBER_UNITS) {
    if (v < size) continue;
    // Whole tenths, floored: never rounds 999,999,999 up to "1000m".
    const tenths = Math.floor((v * 10) / size);
    return `${tenths / 10}${suffix}`;
  }
  return v.toLocaleString("en-US");
}

/** Base number of kills required to reach the boss on floor 1. */
export const KILLS_PER_LEVEL = 5;

/** Returns the number of regular kills needed to clear a given floor before the boss spawns. */
export function killsForFloor(dungeonLevel: number): number {
  return KILLS_PER_LEVEL + Math.floor(dungeonLevel / 5) * 2;
}

/** Multiplier applied to total party DPS when computing a manual click's burst damage. */
export const CLICK_DAMAGE_MULTIPLIER = 2.0;

/** Maximum number of messages retained in the combat log. */
export const MAX_LOG = 6;

/** Default maximum number of items the loot pool can hold (before Guild Hall expansion). */
export const LOOT_MAX = 8;

/** Probability that a regular enemy kill produces a loot drop. */
export const DROP_CHANCE = 0.45;
/** The most an ordinary enemy's drop chance can reach, whatever the bonuses. */
export const DROP_CHANCE_CAP = 0.75;
/** How many floors deeper a constellation-boosted drop rolls its quality. */
export const QUALITY_BOOST_LEVELS = 8;
/**
 * Each fall on the run's deepest floor adds this much chance of a better drop.
 * Small on purpose: in simulated runs, 5% a fall at 8 floors deeper put the party
 * 5 to 7 floors further on; these numbers put it one or two further.
 */
export const GRUDGE_PER_DEATH = 0.03;
/** The most the grudge can add. */
export const GRUDGE_CAP = 0.15;
/** How many floors deeper a grudge drop rolls its quality: one quality tier. */
export const GRUDGE_LEVELS = 4;

/** One line of the Return to Town summary: a stable key for tests, and the words shown. */
export interface SummaryLine { key: string; label: string }
/** One labelled number in a breakdown the player can read (#74). */
export interface Factor { label: string; value: number }
/** A hero's crit chance, its sources, and how much a crit multiplies damage. */
export interface CritInfo { chance: number; multiplier: number; sources: Factor[] }
/** One hero's share of party damage. */
export interface HeroDps {
  name: string;
  /** Additive parts of base DPS: class & level, gear, runes. */
  parts: Factor[];
  /** This hero's own multipliers, in the order combat applies them. */
  factors: Factor[];
  crit: CritInfo;
  /** Average DPS after this hero's factors and crits, before party-wide ones. */
  average: number;
  /** Why the hero deals nothing right now, if so. */
  inactive?: string;
}
/** Where the party's damage comes from. */
export interface PartyDpsBreakdown {
  heroes: HeroDps[];
  /** Party-wide multipliers in effect, in the order combat applies them. */
  factors: Factor[];
  /** Runesmith's flat extra, added before the party-wide multipliers. */
  runesmith: number;
  /** Average damage per second, crits averaged in. */
  average: number;
}
/** The chance an ordinary enemy drops loot. */
export interface DropChanceBreakdown { parts: Factor[]; cap: number; total: number; capped: boolean }
/** The current floor's loot table. */
export interface LootOdds {
  drop: DropChanceBreakdown;
  effective_level: number;
  quality_boost_chance: number;
  /** Chance a drop rolls GRUDGE_LEVELS deeper, and the floor the grudge is held against. */
  grudge_chance: number;
  grudge_floor: number;
  quality: Record<string, number>;
}

/** DPS multiplier bonus added per DPS-upgrade level. */
export const DPS_UPGRADE_EFFECT = 0.15;

/** Click damage multiplier bonus added per click-upgrade level (+5% per level). */
export const CLICK_UPGRADE_EFFECT = 0.05;

/** Max-HP multiplier applied per HP-upgrade level (+5% of current max HP per level). */
export const HP_UPGRADE_EFFECT = 0.05;

/** Damage reduction added per defense-upgrade level. */
export const DEFENSE_UPGRADE_EFFECT = 0.01;

/** DPS multiplier applied to a Fighter or Paladin while their HP is at or below 50%. */
export const BLOODLUST_MULTIPLIER = 1.6;

/** Incoming damage multiplier applied to enemies while Expose Weakness / Hunter's Mark is active. */
export const EXPOSE_WEAKNESS_MULT = 1.25;

/** Seconds between each Mana Surge auto-burst. */
export const MANA_SURGE_INTERVAL = 20;

/** DPS multiplier applied during a Mana Surge burst. */
export const MANA_SURGE_MULTIPLIER = 5;

/** Probability that a click triggers Lucky Strike. */
export const LUCKY_STRIKE_CHANCE = 0.25;
/** Eagle Eye's chance to fire on a click. Quoted in the log (§4: state the odds). */
export const EAGLE_EYE_CHANCE = 0.30;
/** Chance a boss drops a lesser rune once the Rune Forge is built. */
export const BOSS_RUNE_CHANCE = 0.20;
/** Chance an elite drops a lesser rune once the Rune Forge is built. */
export const ELITE_RUNE_CHANCE = 0.10;
/** Chance an elite also drops a set piece. */
export const ELITE_SET_PIECE_CHANCE = 0.15;
/** Plunderer's Kit (3 pieces): how many times likelier an elite's rune drop is. */
export const PLUNDERER_RUNE_MULT = 3;
/** Chance a boss drops an artifact, from dungeon 3 on. */
export const BOSS_ARTIFACT_CHANCE = 0.10;

/** Whetstone: party damage multiplier while it lasts (#15). */
export const WHETSTONE_MULT = 1.5;
/** Lucky charm: added to the drop chance while it lasts, still under the cap. */
export const LUCKY_CHARM_BONUS = 0.15;
/** Gold draught: boss gold multiplier while it lasts. */
export const GOLD_DRAUGHT_MULT = 1.5;

/** Enchanting (#15): an item's first enchant costs this many times a boss's gold at your deepest floor. */
export const ENCHANT_PRICE_BOSS_GOLD = 2;
/** Each further enchant on the same item costs this much more than the last. */
export const ENCHANT_PRICE_GROWTH = 1.5;

/** One Quartermaster item as the UI shows it. */
export interface ConsumableView { id: ConsumableId; name: string; icon: string; effect: string; price: number; charges: number; unit: "kills" | "bosses" | null }

/** Click damage multiplier when Lucky Strike procs. */
export const LUCKY_STRIKE_MULTIPLIER = 3;

/** Click damage multiplier granted by the Empower ability. */
export const EMPOWER_MULTIPLIER = 2;

/** Minimum dungeon floor (highest_level) required to trigger a prestige. */
export const PRESTIGE_UNLOCK_LEVEL = 20;
/** Floors past PRESTIGE_UNLOCK_LEVEL per extra renown. */
export const FLOORS_PER_RENOWN = 5;

/** The deepest floor that pays one more renown than `best` does (see prestigePointsPreview). */
export function nextRenownFloor(best: number): number {
  if (best < PRESTIGE_UNLOCK_LEVEL) return PRESTIGE_UNLOCK_LEVEL;
  return PRESTIGE_UNLOCK_LEVEL + (Math.floor((best - PRESTIGE_UNLOCK_LEVEL) / FLOORS_PER_RENOWN) + 1) * FLOORS_PER_RENOWN;
}

/** How far `best` is toward nextRenownFloor, from 0 up to (not including) 1. Before the unlock, toward floor 20. */
export function renownProgress(best: number): number {
  const next = nextRenownFloor(best);
  const from = best < PRESTIGE_UNLOCK_LEVEL ? 0 : next - FLOORS_PER_RENOWN;
  return (best - from) / (next - from);
}


/** Minimum dungeon floor (highest_level) required to venture from dungeon 1. */
export const VENTURE_UNLOCK_LEVEL = 40;

/** Returns the floor required to venture from the given dungeon (increases by 5 per dungeon). */
export function ventureUnlockLevel(dungeonIndex: number): number {
  return VENTURE_UNLOCK_LEVEL + dungeonIndex * 5;
}

/** Gold earned per idle companion DPS-point per real second after venturing. */
export const IDLE_GOLD_RATE = 0.01;

/** Returns the prestige point cost for the next purchase of a given upgrade type. */
export function prestigeUpgradeCost(type: string, currentStacks: number): number {
  if (type === "stash") return STASH_TIER_COSTS[currentStacks] ?? Infinity;
  if (SCALING_PRESTIGE_UPGRADES.has(type)) {
    return PRESTIGE_SHOP_COSTS[type] + currentStacks;
  }
  return PRESTIGE_SHOP_COSTS[type];
}

/** Floor at which dungeon corruption begins dealing passive damage to the party (dungeon 2+ only). */
export const CORRUPTION_FLOOR = 20;
/** Fraction of a member's maxHealth lost per second per floor of depth beyond CORRUPTION_FLOOR. */
export const CORRUPTION_RATE_PER_FLOOR = 0.0015;
/** Lifesteal is reduced by this fraction per floor of depth, capped at 90%. */
export const CORRUPTION_HEAL_REDUCTION_PER_FLOOR = 0.06;

/** Fraction by which enemy attack DPS is reduced while Entangle is active. */
export const ENTANGLE_REDUCTION = 0.60;

/** Seconds into a boss/elite fight before enrage triggers (at floor 1). */
export const BOSS_ENRAGE_TRIGGER = 15;
/** Minimum enrage trigger — reduced by 1s per 5 dungeon floors, but never below this. */
export const BOSS_ENRAGE_TRIGGER_MIN = 5;
/** Seconds between enrage multiplier steps after trigger (at floor 1). */
export const BOSS_ENRAGE_STEP = 10;
/** Minimum enrage step — reduced by 1s per 5 dungeon floors, same schedule as trigger. */
export const BOSS_ENRAGE_STEP_MIN = 5;

export const BATTLE_CRY_MULT    = 2.0;
export const SHADOW_STRIKE_MULT = 3.0;
export const ARCANE_SURGE_MULT  = 3.0;
export const VOLLEY_MULT        = 2.5;
/** Fraction of max HP Consecrate heals. */
export const CONSECRATE_HEAL    = 0.50;

/** Extra heroes of a skill's class that strengthen it; more than this adds nothing. */
export const SKILL_STACK_MAX_EXTRA = 3;
/** Cooldown cut per extra hero of the skill's class. */
export const SKILL_STACK_COOLDOWN_CUT = 0.15;
/** Each extra hero adds this share of the skill's bonus again. */
export const SKILL_STACK_POWER = 0.5;

/** Heroes of a class beyond the first, capped at {@link SKILL_STACK_MAX_EXTRA}. */
export function skillExtraHeroes(count: number): number {
  return Math.min(SKILL_STACK_MAX_EXTRA, Math.max(0, count - 1));
}

/** A skill's cooldown in kills with `count` heroes of its class. */
export function stackedCooldown(base: number, count: number): number {
  return Math.round(base * (1 - SKILL_STACK_COOLDOWN_CUT * skillExtraHeroes(count)));
}

/** A damage multiplier with `count` heroes of its class: the bonus over ×1 grows. */
export function stackedMult(mult: number, count: number): number {
  return 1 + (mult - 1) * (1 + SKILL_STACK_POWER * skillExtraHeroes(count));
}

/** Fraction of max HP Consecrate heals with `count` paladins. */
export function stackedHeal(count: number): number {
  return Math.min(1, CONSECRATE_HEAL * (1 + SKILL_STACK_POWER * skillExtraHeroes(count)));
}

/** How much Entangle cuts enemy attack with `count` druids: the damage let through shrinks. */
export function stackedEntangle(count: number): number {
  return 1 - (1 - ENTANGLE_REDUCTION) / (1 + SKILL_STACK_POWER * skillExtraHeroes(count));
}

/** Lifesteal effectiveness against boss and elite enemies. */
export const BOSS_LIFESTEAL_MULT = 0.25;

/** A companion's name. Upgrades and runes are kept by name, so one that matches the hero's gets a "II". */
function companionName(cls: string, slotIdx: number, heroName: string): string {
  const name = (COMPANION_NAMES[cls] ?? COMPANION_NAMES.fighter)[slotIdx] ?? "Companion";
  return name === heroName ? `${name} II` : name;
}

/** Generates a random set piece at the given effective level (random set, random slot from that set). */
function randomSetDrop(effectiveLevel: number, rng: RNG): GearItem {
  const setDef = SET_DEFS[Math.floor(rng() * SET_DEFS.length)];
  const setSlot = setDef.slots[Math.floor(rng() * setDef.slots.length)] as Slot;
  return getSetItem(setDef.id, setSlot, effectiveLevel, rng);
}

/** Applies the per-character side effect (xp/hp/defense) of buying one upgrade level. dps/click are read on tick. */
function applyUpgradeStatEffect(char: Character, type: UpgradeType): void {
  if (type === "xp") {
    char.xpMultiplier += UPGRADE_EFFECTS.xp;
  } else if (type === "hp") {
    const hpGain = Math.round(char.maxHealth * HP_UPGRADE_EFFECT);
    char.maxHealth += hpGain;
    char.health = Math.min(char.maxHealth, char.health + hpGain);
  } else if (type === "defense") {
    char.damageReduction = Math.min(0.95, char.damageReduction + DEFENSE_UPGRADE_EFFECT);
  }
}

/** Fraction of missing HP restored after each enemy kill. */
export const COMBAT_HEAL_FRACTION = 0.12;

/** Maximum offline time (in seconds) credited for idle gold catch-up. */
export const OFFLINE_GOLD_CAP_SECONDS = 8 * 3600; // 8 hours

/** How fast the party fights while the game is closed, against fighting live. */
export const AWAY_FIGHT_RATE = 0.25;
/** Longest boss fight, in seconds, the party takes on while the game is closed. */
export const AWAY_BOSS_SECONDS = 30;

/** What the party brought back from time away. `levels` counts the lead's. */
export interface AwayReport { gold: number; kills: number; levels: number; items: number; floor: number }

/** Gold at run start for a given starting_gold prestige level.
 *  Covers the cost of every upgrade type up to that level for one character. */
export function startingGoldForLevel(level: number): number {
  if (level === 0) return 0;
  const sum = Object.values(UPGRADE_BASES).reduce((s, b) => s + b, 0); // 375
  return Math.floor(sum * (Math.pow(2, level) - 1));
}

/** XP multiplier bonus added per xp_bonus prestige upgrade level. */
export const XP_BONUS_PER_LEVEL = 0.10;

/** Gold earn multiplier bonus added per gold_bonus prestige upgrade level. */
export const GOLD_BONUS_PER_LEVEL = 0.10;

/** Party DPS multiplier bonus added per dps_bonus prestige upgrade level. */
export const DPS_BONUS_PER_LEVEL = 0.05;

/** Gold multiplier bonus per additional party member beyond the first. */
export const PARTY_GOLD_BONUS_PER_MEMBER = 0.20;

/** Snapshot of a retired hero, stored permanently in the Hall of Fame. */
export interface RetiredHero {
  name: string;
  characterClass: string;
  level: number;
  highestFloor: number;
  dungeonIndex: number;
  prestigeCount: number;
  score: number;
  retiredOn: string; // ISO date string
}

export type AchievementCategory = "combat" | "explorer" | "collector" | "wealth" | "prestige" | "guild" | "runes";
export type AchievementTierLabel = "bronze" | "silver" | "gold";

export interface AchievementReward {
  type: "gold" | "prestige_points" | "title" | "avatar" | "border";
  value?: number;
  title?: string;
  cosmetic?: string; // avatar id or border id
}

export interface AchievementTier {
  label: AchievementTierLabel;
  threshold: number;
  reward?: AchievementReward;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  hidden: boolean;
  tiers?: AchievementTier[];
  reward?: AchievementReward;
  getValue: (gs: GameState) => number;
}

export interface AchievementUnlock {
  id: string;
  tier?: AchievementTierLabel;
  name: string;
  reward?: AchievementReward;
  wasHidden?: boolean;
}

/** The five stat categories that can be upgraded per character. */
type UpgradeType = "dps" | "xp" | "click" | "hp" | "defense";

/** Current level for each upgrade type on a single character. */
type UpgradeLevels = Record<UpgradeType, number>;

/** Full serialized snapshot of a {@link GameState}, sent to the renderer after every action. */
export interface GameStateDict {
  run_id: string;
  dungeon_level: number;
  gold: number;
  kills: number;
  deaths: number;
  highest_level: number;
  monsters_left: number;
  enemy: EnemyDict;
  party: ReturnType<Character["toDict"]>[];
  /** Live snapshots only (`respond()`); never written to a save (#74). */
  dps_breakdown?: PartyDpsBreakdown;
  /** Live snapshots only (`respond()`); never written to a save (#74). */
  loot_odds?: LootOdds;
  loot_pool: GearItemDict[];
  upgrades: Record<string, Record<UpgradeType, { level: number; cost: number; effect: number }>>;
  log: string[];
  prestige_points: number;
  lifetime_kills: number;
  lifetime_deaths: number;
  lifetime_best_level: number;
  lifetime_enemy_kills: Record<string, number>;
  total_prestiges: number;
  prestige_upgrades: Record<string, number>;
  prestige_party_classes: Record<string, string>;
  prestige_available: boolean;
  prestige_points_preview: number;
  checkpoint_level: number;
  auto_sell_qualities: string[];
  auto_equip_enabled: boolean;
  auto_sell_enabled: boolean;
  auto_upgrade_enabled: boolean;
  floor_kills: number;
  dungeon_index: number;
  idle_gold_rate: number;
  venture_available: boolean;
  death_floors: Record<number, number>;
  guild_upgrades: Record<string, number>;
  skill_available: string | null;
  companion_skills_available: string[];
  skill_cooldowns: Record<string, number>;
  /** Each skill's full cooldown in kills, after the same-class bonus. */
  skill_cooldown_totals: Record<string, number>;
  /** Heroes in the party of each skill's class. */
  skill_class_counts: Record<string, number>;
  active_effects: Record<string, number>;
  loot_max: number;
  saved_at: number;
  achievements_unlocked: string[];
  earned_title: string;
  lifetime_gold: number;
  lifetime_loot: number;
  lifetime_sold: number;
  lifetime_boss_kills: number;
  lifetime_legendary: number;
  lifetime_divine: number;
  lifetime_divine_sold: number;
  lifetime_elite_kills: number;
  lifetime_runes_sold: number;
  lifetime_runes_combined: number;
  lifetime_skill_activations: number;
  lifetime_upgrades_bought: number;
  pending_achievements: AchievementUnlock[];
  rune_inventory: Rune[];
  earned_titles: string[];
  gear_stash: GearItemDict[];
  artifact_inventory?: ArtifactInstance[];
  kill_streak?: number;
  lifetime_best_kill_streak?: number;
  /** Kills or bosses left on active Quartermaster items (#15). */
  consumable_charges?: Partial<Record<ConsumableId, number>>;
  /** Live snapshots only: the Quartermaster's stock, priced (#15). */
  consumables?: ConsumableView[];
  earned_avatars?: string[];
  earned_borders?: string[];
  selected_avatar?: string;
  selected_border?: string;
  lifetime_clicks?: number;
  achievement_progress?: Record<string, number>;
  achievement_progress_ts?: number;
  auto_prestige_enabled?: boolean;
  auto_prestige_threshold?: number;
  auto_skill_enabled?: boolean;
  all_skills_unlocked?: boolean;
  boss_enrage_time?: number;
  boss_enrage_mult?: number;
  retired_heroes?: RetiredHero[];
  retirement_count?: number;
  unlocked_hero_classes?: string[];
  legacy_titles?: string[];
  needs_hero_creation?: boolean;
  constellation_shards?: number;
  constellation_nodes?: string[];             // legacy format — levels default to 1 on load
  constellation_node_levels?: Record<string, number>;
  party_version?: number;
  /** A boss rush in progress (#19). `enemy` stays the normal run's. */
  rush?: RushDict;
  /** Rush bosses already rewarded since the last Return to Town or Venture. */
  rush_paid?: number;
  /** Renown rushes have paid since the last Return to Town or Venture. */
  rush_renown?: number;
  rush_best?: RushBest;
  /** Live snapshots only: what the rush that just ended brought. */
  rush_report?: string;
}

/** Per-tick party flags and totals, gathered once per tick by GameState.scanParty(). */
interface PartyScan {
  hasExpose: boolean;
  hasMark: boolean;
  divineWrathActive: boolean;
  hasRegrowth: boolean;
  partyHaste: number;
  partyLifesteal: number;
  partyBelow50: boolean;
}

/** Central game loop: owns all mutable state and exposes action methods that return serialized JSON. */
export class GameState {
  /** The active party for the current dungeon. */
  party: Party;
  /** Current dungeon floor (resets on prestige/venture). */
  dungeonLevel = 1;
  /** Current gold balance. */
  gold = 0;
  /** Enemy kills this prestige run. */
  kills = 0;
  /** Party deaths this prestige run. */
  deaths = 0;
  /** Deepest floor reached this prestige run. */
  highestLevel = 1;
  /** Recent combat log messages (capped at MAX_LOG). */
  log: string[] = [];
  /** Items currently in the loot chest awaiting equip or sell. */
  lootPool: GearItem[] = [];
  /** The enemy currently being fought. */
  enemy: Enemy;
  /** Upgrade levels keyed by character name then upgrade type. */
  upgrades: Record<string, UpgradeLevels> = {};
  /** Prestige points available to spend in the Prestige Shop. */
  prestigePoints = 0;
  /** Total kills across all prestige runs (never resets). */
  lifetimeKills = 0;
  /** Total deaths across all prestige runs (never resets). */
  lifetimeDeaths = 0;
  /** Highest floor ever reached across all prestige runs. */
  lifetimeBestLevel = 1;
  /** Kill count per enemy name, used in the Lifetime Stats breakdown. */
  lifetimeEnemyKills: Record<string, number> = {};
  /** Number of prestiges performed (never resets). */
  totalPrestiges = 0;
  /** Purchased prestige upgrade stacks, keyed by upgrade type. */
  prestigeUpgrades: Record<string, number> = {};
  /** Class chosen for each companion slot, persisted across prestiges. */
  prestigePartyClasses: Record<string, string> = {};
  /** Quality tier names currently enabled for auto-sell. */
  autoSellQualities: string[] = [];
  /** Whether auto-equip runs automatically on loot drops. */
  autoEquipEnabled = true;
  /** Whether auto-sell runs automatically on loot drops. */
  autoSellEnabled = true;
  /** Whether auto-upgrade runs automatically after each kill. */
  autoUpgradeEnabled = true;
  /** Floor to respawn on after a party wipe (set every 10 floors). */
  checkpointLevel = 1;
  /** Regular kills on the current floor (resets when the boss spawns). */
  floorKills = 0;
  /** Number of times the player has ventured (0 = first dungeon). */
  dungeonIndex = 0;
  /** Gold per second passively earned from idle companions in previous dungeons. */
  idleGoldRate = 0;
  /** Purchased Guild Hall upgrade stacks, keyed by upgrade id. */
  guildUpgrades: Record<string, number> = {};
  /** Death count per dungeon floor this run (floor → count); resets on prestige/venture. */
  deathFloors: Record<number, number> = {};
  /** Unix-ms timestamp of the last activation per skill id (for cooldown tracking). */
  skillCooldowns: Record<string, number> = {};
  /** Unix-ms expiry timestamp per active skill effect; entries are pruned on tick. */
  activeEffects: Record<string, number> = {};
  /**
   * Randomness source for every roll this state makes (bible §6).
   *
   * Defaults to {@link defaultRng}; pass a seeded {@link RNG} to the constructor to
   * make an entire playthrough reproducible. Deliberately **not** serialized — a
   * restored save resumes with a fresh source rather than replaying a sequence.
   */
  private readonly rng: RNG;
  /** Unique ID for this save file — generated once on new game, survives prestiges. */
  runId: string = newId();
  /** Unix-ms timestamp when the state was last serialized (used for offline catch-up). */
  savedAt = 0;
  /** Total gold ever earned across all runs (never resets). */
  lifetimeGold = 0;
  /** Total items ever looted across all runs (never resets). */
  lifetimeLoot = 0;
  /** Total items ever sold across all runs (never resets). */
  lifetimeSold = 0;
  /** Total boss kills across all runs (never resets). */
  lifetimeBossKills = 0;
  /** 1 once the player has ever obtained a legendary item; never resets. */
  lifetimeLegendary = 0;
  /** 1 once the player has ever obtained a divine item; never resets. */
  lifetimeDivine = 0;
  /** 1 once the player has ever sold a divine item; never resets. */
  lifetimeDivineSold = 0;
  /** Total elite enemies killed across all runs. */
  lifetimeEliteKills = 0;
  /** Total runes sold across all runs. */
  lifetimeRunesSold = 0;
  /** Total runes combined across all runs. */
  lifetimeRunesCombined = 0;
  /** Total skill activations across all runs. */
  lifetimeSkillActivations = 0;
  /** Total stat upgrades bought across all runs. */
  lifetimeUpgradesBought = 0;
  /** Set of achievement/tier IDs that have been awarded. */
  achievementsUnlocked: Set<string> = new Set();
  /** Active cosmetic title earned from an achievement. */
  earnedTitle = "nobody";
  /** Achievement unlocks queued for toast notifications; cleared after each respond(). */
  pendingAchievements: AchievementUnlock[] = [];
  /** Runes held in the player's rune inventory, awaiting branding. */
  runeInventory: Rune[] = [];
  /** Items saved in the cross-prestige gear stash. */
  gearStash: GearItem[] = [];
  /** Leveled artifact instances held in the shared inventory (persists through prestige). */
  artifactInventory: ArtifactInstance[] = [];
  /** Consecutive kills without a party wipe (used by Berserker's Eye / Titan's Eye). */
  killStreak = 0;
  /** Highest kill streak ever reached in a single run (never resets). */
  lifetimeBestKillStreak = 0;
  /** Total manual clicks across all runs (never resets). */
  lifetimeClicks = 0;
  /** Set of avatar IDs the player has earned via achievements. */
  earnedAvatars: Set<string> = new Set(["default"]);
  /** Set of border IDs the player has earned via achievements. */
  earnedBorders: Set<string> = new Set(["none"]);
  /** Currently active avatar ID. */
  selectedAvatar = "default";
  /** Currently active border ID. */
  selectedBorder = "none";
  /** Whether auto-prestige fires automatically when prestige is available and threshold is met. */
  autoPrestigeEnabled = false;
  /** Whether auto-skill cycles and fires one ready skill per enemy kill. */
  autoSkillEnabled = false;
  /** Index into the owned-skills list for the auto-skill cycle. */
  private skillCycleIdx = 0;
  bossEncounterTime = 0;
  /** Minimum prestige_points_preview required to trigger auto-prestige. */
  autoPrestigeThreshold = 5;
  /** Hall of Fame records for all retired heroes. */
  retiredHeroes: RetiredHero[] = [];
  /** Total number of times a hero has been retired. */
  retirementCount = 0;
  /** Hero classes unlocked through retirement legacy rewards. */
  unlockedHeroClasses: Set<string> = new Set(["fighter", "rogue", "mage"]);
  /** Titles earned through retirement legacy rewards. */
  legacyTitles: Set<string> = new Set();
  /** True when a hard reset has occurred and the player must create a new hero. */
  needsHeroCreation = false;
  /** Soul shards available to spend in the Constellation tree. */
  constellationShards = 0;
  /** Levels invested in each constellation node (0 = not unlocked). */
  constellationNodeLevels: Map<string, number> = new Map();
  /** Kills or bosses left on each active Quartermaster item (#15). Cleared by Return to Town. */
  consumableCharges: Partial<Record<ConsumableId, number>> = {};
  /** Tracks whether Last Stand has fired this floor. */
  lastStandUsedThisFloor = false;
  /** The boss rush in progress, or null in the normal run (#19). */
  rush: RushState | null = null;
  /** Rush bosses already rewarded this run: each one pays once. */
  rushPaid = 0;
  /** Renown rushes have paid this run; capped by {@link rushRenownCap}. */
  rushRenown = 0;
  rushBest: RushBest = { bosses: 0, floor: 0, dungeon: 0 };
  private pendingRushReport = "";

  private _cbCache: ConstellationBonuses | null = null;
  private _achCache: Record<string, number> = {};
  private _achCacheTime = 0;
  private _titlesCache: string[] | null = null;
  private _stateCache: GameStateDict | null = null;
  private _lastJson = "";
  private _lootCache: GearItemDict[] | null = null;
  private _stashCache: GearItemDict[] | null = null;
  private _artifactInvCache: { id: ArtifactEffectId; level: number; fuel: number }[] | null = null;
  private _upgradesCache: GameStateDict["upgrades"] | null = null;
  private _achievementsListCache: string[] | null = null;
  /** Incremented on any structural party change (level, gear, runes, artifacts). Used as a cheap render cache key. */
  partyVersion = 0;

  /** Current loot chest capacity, expanding with Expanded Armory guild upgrades. */
  get lootMax(): number { return 8 + 2 * this.guildLevel("expanded_armory"); }
  /** Maximum stash capacity based on the stash prestige upgrade level (0 if not unlocked). */
  get stashMax(): number {
    const level = this.prestigeUpgrades["stash"] ?? 0;
    if (level === 0) return 0;
    return STASH_SIZES[level - 1] ?? 15;
  }

  constructor(name = "Hero", characterClass = "fighter", rng: RNG = defaultRng) {
    this.rng = rng;
    this.party = new Party();
    this.party.addPlayer(new Character(name, characterClass, 1));
    this.enemy = generateEnemy(this.dungeonLevel, this.dungeonIndex, this.rng);
    for (const c of this.party.team) {
      this.upgrades[c.name] = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
    }
  }

  /** Returns the effective DPS for a character, applying the per-level DPS upgrade multiplier. */
  private effectiveDps(c: Character): number {
    return c.dps * (1 + DPS_UPGRADE_EFFECT * (this.upgrades[c.name]?.dps ?? 0));
  }

  private get constellationBonuses(): ConstellationBonuses {
    if (!this._cbCache) {
      this._cbCache = getConstellationBonuses(this.constellationNodeLevels);
    }
    return this._cbCache;
  }

  /** Returns the click damage multiplier from click upgrades across all alive party members. */
  private clickUpgradeMult(): number {
    const totalLevels = this.party.team
      .filter(c => c.isAlive())
      .reduce((s, c) => s + (this.upgrades[c.name]?.click ?? 0), 0);
    return 1 + CLICK_UPGRADE_EFFECT * totalLevels;
  }

  /**
   * Advances the game simulation by `dt` seconds.
   * Applies idle gold, mana surges, passive DPS, enemy attacks, and death checks.
   * Returns serialized JSON state.
   */
  tick(dt: number): string {
    this.step(dt);
    return this.respond();
  }

  /** Plays `seconds` of live fighting in one go: a tab the browser slowed down, catching up. */
  advance(seconds: number): string {
    for (let i = Math.round(seconds / 0.1); i > 0; i--) this.step(0.1);
    return this.respond();
  }

  /** One slice of the fight, without building the snapshot. */
  private step(dt: number): void {
    if (this.idleGoldRate > 0) this.earnGold(this.idleGoldRate * dt);
    // Mana Surge fires before regular DPS so we can early-return if the enemy dies
    if (this.applyManaSurge(dt)) return;

    const scan = this.scanParty();
    const damageDealt = this.computePartyDps(scan, dt);
    this.enemy.hp -= damageDealt;
    if (this.enemy.hp <= 0) {
      this.onEnemyDeath();
      return;
    }

    // Boss enrage timer: accumulate time on boss/elite encounters
    if (this.enemy.isBoss || this.enemy.isElite) {
      this.bossEncounterTime += dt;
    }

    // Corruption: scales with floor depth × dungeon number (dungeon 2+ only)
    const corruptionDepth = this.dungeonIndex >= 1 ? Math.max(0, this.fightFloor - CORRUPTION_FLOOR) : 0;
    const corruptionMult = Math.min(20, corruptionDepth * this.dungeonIndex);
    const healReduction = Math.min(0.90, corruptionMult * CORRUPTION_HEAL_REDUCTION_PER_FLOOR);

    this.applyLifesteal(damageDealt, scan, healReduction);
    this.applyEnemyDamage(dt);
    this.applyCorruption(corruptionMult, dt);

    this.applyLastStandIfActive();
    if (this.party.team.every(c => !c.isAlive())) {
      this.onPlayerDeath();
    }
    // Auto-prestige: fire when enabled and preview meets threshold
    if (!this.rush && this.autoPrestigeEnabled && this.highestLevel >= PRESTIGE_UNLOCK_LEVEL &&
        this.prestigePointsPreview() >= this.autoPrestigeThreshold) {
      this.doPrestige();
    }
  }

  /** Advances Mana Surge timers and applies surge damage. Returns true if the enemy died. */
  private applyManaSurge(dt: number): boolean {
    for (const c of this.party.team) {
      if (!c.isAlive()) continue;
      if (c.abilities.includes("mana_surge") && c.inventory.equippedItems().length > 0) {
        c.surgeTimer += dt;
        if (c.surgeTimer >= MANA_SURGE_INTERVAL) {
          c.surgeTimer -= MANA_SURGE_INTERVAL;
          const surgeDmg = this.effectiveDps(c) * MANA_SURGE_MULTIPLIER;
          this.enemy.hp -= surgeDmg;
          this.addLog(`${c.name}'s Mana Surge hits for ${surgeDmg.toFixed(1)} damage.`);
          if (this.enemy.hp <= 0) { this.onEnemyDeath(); return true; }
        }
      }
    }
    return false;
  }

  /** Collects per-tick party flags and totals in a single pass over the team.
   *  Safe to compute up-front: nothing between here and lifesteal changes party health or alive status. */
  private scanParty(): PartyScan {
    let hasExpose = false, hasMark = false, hasDead = false, hasDivineWrath = false, hasRegrowth = false;
    let partyHaste = 0, partyLifesteal = 0, partyBelow50 = false;
    for (const c of this.party.team) {
      if (!c.isAlive()) { hasDead = true; continue; }
      if (c.abilities.includes("expose_weakness")) hasExpose = true;
      if (c.abilities.includes("hunters_mark")) hasMark = true;
      if (c.abilities.includes("divine_wrath")) hasDivineWrath = true;
      if (c.abilities.includes("regrowth")) hasRegrowth = true;
      partyHaste += c.haste;
      partyLifesteal += c.lifesteal;
      if (c.health <= c.maxHealth * 0.5) partyBelow50 = true;
    }
    return {
      hasExpose, hasMark, hasRegrowth, partyHaste, partyLifesteal, partyBelow50,
      divineWrathActive: hasDead && hasDivineWrath,
    };
  }

  /** Computes the party's total damage output for this tick (DPS × multipliers × dt). */
  private computePartyDps(scan: PartyScan, dt: number): number {
    let baseDps = 0;
    for (const c of this.party.team) {
      if (!c.isAlive()) continue;
      if (c.inventory.equippedItems().length === 0) continue;
      let { dps } = this.heroFactors(c);
      const crit = this.critFor(c);
      if (crit.chance > 0 && this.rng() < crit.chance) dps *= crit.multiplier;
      baseDps += dps;
    }
    // Runesmith: added per hero, in team order, so float totals are unchanged.
    for (const term of this.runesmithTerms()) baseDps += term;
    const { pre, dmg } = this.partyFactors(scan);
    const totalDps = pre.reduce((acc, f) => acc * f.value, baseDps);
    const dmgMult = dmg.reduce((acc, f) => acc * f.value, 1);
    return totalDps * dmgMult * dt;
  }

  /**
   * One hero's DPS after its own multipliers, before crits — with each factor
   * labelled for the breakdown (#74). Combat and the tooltip both read this.
   */
  private heroFactors(c: Character): { dps: number; factors: Factor[] } {
    const upgrades = 1 + DPS_UPGRADE_EFFECT * (this.upgrades[c.name]?.dps ?? 0);
    const factors: Factor[] = [{ label: "DPS upgrades", value: upgrades }];
    let dps = c.dps * upgrades;
    if (c.abilities.includes("bloodlust") && c.health <= c.maxHealth * 0.5) {
      dps *= BLOODLUST_MULTIPLIER;
      factors.push({ label: "Bloodlust", value: BLOODLUST_MULTIPLIER });
    }
    // Berserker's Eye: streak-based DPS bonus, scales with level
    const eyeSlot = c.artifactSlots.find(s => s?.id === "berserkers_eye");
    if (eyeSlot) {
      const eyeDef = ARTIFACT_DEFS[eyeSlot.id];
      const mult = eyeSlot.level + 1;
      const streakBonus = Math.min(this.killStreak * eyeDef.effectValue * mult, (eyeDef.cap ?? 1) * mult);
      dps *= (1 + streakBonus);
      factors.push({ label: "Berserker's Eye", value: 1 + streakBonus });
    }
    // Warlord's Sigil: flat DPS bonus per level
    const sigilSlot = c.artifactSlots.find(s => s?.id === "warlords_sigil");
    if (sigilSlot) {
      const sigil = 1 + ARTIFACT_DEFS["warlords_sigil"].effectValue * (sigilSlot.level + 1);
      dps *= sigil;
      factors.push({ label: "Warlord's Sigil", value: sigil });
    }
    return { dps, factors };
  }

  /** A hero's crit chance and multiplier, with where the chance comes from (#74). */
  private critFor(c: Character): CritInfo {
    const cb = this.constellationBonuses;
    let chance = c.critChance + cb.critChanceBonus;
    // c.critChance is one running total; split it back into its sources.
    const gear = c.inventory.equippedItems().reduce((sum, item) => sum + (item.stats.critChance ?? 0), 0);
    const runes = Object.values(c.runes).reduce((sum, r) => sum + (r?.statKey === "critChance" ? r.value : 0), 0);
    const sets = Object.values(c.appliedSetBonuses).reduce((sum, b) => sum + (b.critChance ?? 0), 0);
    const other = c.critChance - gear - runes - sets;
    const sources: Factor[] = [
      { label: "Gear", value: gear },
      { label: "Runes", value: runes },
      { label: "Set bonuses", value: sets },
      { label: "Other", value: other },
      { label: "Constellations", value: cb.critChanceBonus },
    ];
    // Soulbrand: crit bonus per rune, scales with level
    const soulSlot = c.artifactSlots.find(s => s?.id === "soulbrand");
    if (soulSlot) {
      let runeCount = 0;
      for (const r of Object.values(c.runes)) if (r) runeCount++;
      const soul = ARTIFACT_DEFS[soulSlot.id].effectValue * (soulSlot.level + 1) * runeCount;
      chance += soul;
      sources.push({ label: "Soulbrand", value: soul });
    }
    return {
      chance,
      multiplier: cb.perfectKillActive ? 3 : 2,
      sources: sources.filter(s => Math.abs(s.value) > 1e-9),
    };
  }

  /** Runesmith's flat extra per living hero, in team order. */
  private runesmithTerms(): number[] {
    const cb = this.constellationBonuses;
    if (cb.runeBonusMultiplier <= 1.0) return [];
    const terms: number[] = [];
    for (const c of this.party.team) {
      if (!c.isAlive()) continue;
      let runeBaseDps = 0;
      for (const r of Object.values(c.runes ?? {})) {
        if (r && r.statKey === "dps") runeBaseDps += r.value;
      }
      terms.push(runeBaseDps * (cb.runeBonusMultiplier - 1.0));
    }
    return terms;
  }

  /**
   * Party-wide multipliers, in the order combat applies them. `pre` scales the
   * party's summed DPS; `dmg` scales the damage that lands. Both include
   * factors of 1 so combat's arithmetic is unchanged; the breakdown hides them.
   */
  private partyFactors(scan: PartyScan): { pre: Factor[]; dmg: Factor[] } {
    const cb = this.constellationBonuses;
    const active = (id: string, mult: number) => ((this.activeEffects[id] ?? 0) > 0 ? this.skillMult(id, mult) : 1.0);
    return {
      pre: [
        { label: "Haste", value: 1 + scan.partyHaste * cb.hasteMultiplier },
        { label: "Renown DPS bonus", value: 1 + DPS_BONUS_PER_LEVEL * (this.prestigeUpgrades["dps_bonus"] ?? 0) },
        { label: "Constellations", value: cb.dpsMultiplier },
        { label: "Berserker (below half HP)", value: (cb.berserkerActive && scan.partyBelow50) ? 1.30 : 1.0 },
      ],
      dmg: [
        { label: "Expose Weakness", value: scan.hasExpose ? EXPOSE_WEAKNESS_MULT : 1.0 },
        { label: "Hunter's Mark", value: scan.hasMark ? 1.20 : 1.0 },
        { label: "Battle Cry", value: active("skill_battle_cry", BATTLE_CRY_MULT) },
        { label: "Shadow Strike", value: active("skill_shadow_strike", SHADOW_STRIKE_MULT) },
        { label: "Arcane Surge", value: active("skill_arcane_surge", ARCANE_SURGE_MULT) },
        { label: "Volley", value: active("skill_volley", VOLLEY_MULT) },
        { label: "Divine Wrath", value: scan.divineWrathActive ? 1.15 : 1.0 },
        { label: "Whetstone", value: (this.consumableCharges.whetstone ?? 0) > 0 ? WHETSTONE_MULT : 1.0 },
      ],
    };
  }

  /** Where the party's damage comes from, with crits averaged in (#74). */
  partyDpsBreakdown(): PartyDpsBreakdown {
    const scan = this.scanParty();
    const heroes: HeroDps[] = this.party.team.map((c) => {
      const gear = c.inventory.equippedItems().reduce((sum, item) => sum + (item.stats.dps ?? 0), 0);
      const runes = Object.values(c.runes).reduce((sum, r) => sum + (r?.statKey === "dps" ? r.value : 0), 0);
      const parts: Factor[] = [
        { label: "Class & level", value: c.dps - gear - runes },
        { label: "Gear", value: gear },
        { label: "Runes", value: runes },
      ].filter((p) => Math.abs(p.value) > 1e-9);
      const { dps, factors } = this.heroFactors(c);
      const crit = this.critFor(c);
      const p = Math.min(1, Math.max(0, crit.chance));
      const inactive = !c.isAlive()
        ? "Fallen — deals no damage until revived"
        : c.inventory.equippedItems().length === 0
          ? "No gear equipped — a hero needs at least one item to fight"
          : undefined;
      return {
        name: c.name,
        parts,
        factors: factors.filter((f) => f.value !== 1),
        crit,
        average: inactive ? 0 : dps * (1 + p * (crit.multiplier - 1)),
        inactive,
      };
    });
    const runesmith = this.runesmithTerms().reduce((a, b) => a + b, 0);
    const { pre, dmg } = this.partyFactors(scan);
    const all = [...pre, ...dmg];
    const sum = heroes.reduce((a, h) => a + h.average, 0) + runesmith;
    return {
      heroes,
      factors: all.filter((f) => f.value !== 1),
      runesmith,
      average: all.reduce((acc, f) => acc * f.value, sum),
    };
  }

  /** The chance an ordinary enemy drops loot, and what it's made of (#74). */
  dropChanceBreakdown(): DropChanceBreakdown {
    const gearLuckBonus = 0.05 * (this.prestigeUpgrades["gear_luck"] ?? 0);
    // Fortune's Eye: additive drop chance bonus, sum across all equipped copies
    const fortunesEyeBonus = this.party.team.reduce((s, c) => {
      const slot = c.artifactSlots.find(a => a?.id === "fortunes_eye");
      return slot ? s + ARTIFACT_DEFS["fortunes_eye"].effectValue * (slot.level + 1) : s;
    }, 0);
    const luckyCharm = (this.consumableCharges.lucky_charm ?? 0) > 0 ? LUCKY_CHARM_BONUS : 0;
    const raw = DROP_CHANCE + this.dungeonIndex * 0.05 + gearLuckBonus + fortunesEyeBonus + luckyCharm;
    const parts: Factor[] = [
      { label: "Base", value: DROP_CHANCE },
      { label: `Dungeon ${this.dungeonIndex + 1}`, value: this.dungeonIndex * 0.05 },
      { label: "Gear Luck", value: gearLuckBonus },
      { label: "Fortune's Eye", value: fortunesEyeBonus },
      { label: "Lucky charm", value: luckyCharm },
    ].filter((p) => p.label === "Base" || p.value > 0);
    return { parts, cap: DROP_CHANCE_CAP, total: Math.min(DROP_CHANCE_CAP, raw), capped: raw > DROP_CHANCE_CAP };
  }

  /**
   * The grudge: falls on the floor the party can't get past improve its drops.
   * Only the run's deepest floor counts, so getting past it clears the grudge, and
   * falls on easier floors neither add to it nor clear it.
   */
  grudgeChance(): number {
    return Math.min(GRUDGE_CAP, (this.deathFloors[this.highestLevel] ?? 0) * GRUDGE_PER_DEATH);
  }

  /** The chances that an ordinary or elite drop rolls deeper: one or the other, never both. */
  private deeperRollChances(): { constellations: number; grudge: number } {
    const constellations = Math.min(1, this.constellationBonuses.lootQualityBonus / 100);
    return { constellations, grudge: Math.min(1 - constellations, this.grudgeChance()) };
  }

  /** How many floors deeper than its own floor the next drop rolls. */
  private rollDeeperLevels(): number {
    const { constellations, grudge } = this.deeperRollChances();
    if (constellations + grudge <= 0) return 0;
    const roll = this.rng();
    if (roll < constellations) return QUALITY_BOOST_LEVELS;
    return roll < constellations + grudge ? GRUDGE_LEVELS : 0;
  }

  /** The current floor's loot table: drop chance and the odds of each quality (#74). */
  lootOdds(): LootOdds {
    const effectiveLevel = this.dungeonLevel + this.dungeonIndex * 5;
    const { constellations, grudge } = this.deeperRollChances();
    const plain = qualityOdds(effectiveLevel);
    const grudged = qualityOdds(effectiveLevel + GRUDGE_LEVELS);
    const odds = qualityOdds(effectiveLevel, constellations, QUALITY_BOOST_LEVELS)
      .map((p, i) => p + grudge * (grudged[i] - plain[i]));
    return {
      drop: this.dropChanceBreakdown(),
      effective_level: effectiveLevel,
      quality_boost_chance: constellations,
      grudge_chance: grudge,
      grudge_floor: this.highestLevel,
      quality: Object.fromEntries(QUAL.map((q, i) => [q, odds[i]])),
    };
  }


  /** Heals the first injured alive character from lifesteal — reduced by corruption at depth. */
  private applyLifesteal(damageDealt: number, scan: PartyScan, healReduction: number): void {
    const partyLifesteal = scan.partyLifesteal + (scan.hasRegrowth ? 0.05 : 0);
    if (damageDealt > 0 && partyLifesteal > 0) {
      const bossReduction = (this.enemy.isBoss || this.enemy.isElite) ? BOSS_LIFESTEAL_MULT : 1.0;
      const effectiveLifesteal = partyLifesteal * (1 - healReduction) * bossReduction;
      const healTarget = this.party.team.find(c => c.isAlive() && c.health < c.maxHealth);
      if (healTarget) {
        healTarget.health = Math.min(healTarget.maxHealth, healTarget.health + damageDealt * effectiveLifesteal);
      }
    }
  }

  /** Applies the enemy's attack to one random living party member, scaled by party size. */
  private applyEnemyDamage(dt: number): void {
    const cb = this.constellationBonuses;
    const living = this.party.team.filter(c => c.isAlive());
    if (living.length > 0) {
      const target = living[Math.floor(this.rng() * living.length)];
      const partySizeMult = Math.sqrt(this.party.team.length);
      // Warden's Core: additive damage reduction scaled by level, capped at 50%
      let artifactDmgReduction = 0;
      const coreSlot = target.artifactSlots.find(s => s?.id === "wardens_core");
      if (coreSlot) artifactDmgReduction = ARTIFACT_DEFS[coreSlot.id].effectValue * (coreSlot.level + 1);
      const totalDmgReduction = Math.min(0.50, target.damageReduction + artifactDmgReduction) + Math.min(0.35, cb.defenseBonus / 100);
      const entangleMult = (this.activeEffects["skill_entangle"] ?? 0) > 0 ? (1 - stackedEntangle(this.skillHeroes("skill_entangle"))) : 1.0;
      const phaseReduction = cb.phaseStepActive ? 0.85 : 1.0;
      target.health -= this.enemy.attack_dps * entangleMult * this.bossEnrageMult * partySizeMult * dt * (1 - totalDmgReduction) * phaseReduction;
      target.health = Math.max(0, target.health);
    }
  }

  /** Dungeon corruption: all living members lose % of maxHealth per second, scaling with floor depth × dungeon. */
  private applyCorruption(corruptionMult: number, dt: number): void {
    if (corruptionMult > 0) {
      for (const c of this.party.team) {
        if (!c.isAlive()) continue;
        c.health = Math.max(0, c.health - c.maxHealth * corruptionMult * CORRUPTION_RATE_PER_FLOOR * dt);
      }
    }
  }

  /** Deals a burst of click damage. Pass `manual=true` when triggered by the attack button to count toward the clicking feat. */
  click(manual = false): string {
    if (manual) this.lifetimeClicks++;
    const totalDps = this.party.team.reduce((s, c) => c.isAlive() ? s + this.effectiveDps(c) : s, 0);
    const clickBonus = this.party.team.reduce((s, c) => c.isAlive() ? s + c.clickBonus : s, 0);
    const clickCb = this.constellationBonuses;
    let damage = Math.max(1.0, totalDps * CLICK_DAMAGE_MULTIPLIER * 0.1 + clickBonus) * this.clickUpgradeMult() * clickCb.clickDpsMultiplier;
    if (this.party.team.some(c => c.isAlive() && c.abilities.includes("empower"))) damage *= EMPOWER_MULTIPLIER;
    const shadowStrikeActive = (this.activeEffects["skill_shadow_strike"] ?? 0) > 0;
    if (shadowStrikeActive) damage *= this.skillMult("skill_shadow_strike", SHADOW_STRIKE_MULT);
    const hasLuckyStrike = this.party.team.some(c => c.isAlive() && c.abilities.includes("lucky_strike"));
    const hasEagleEye = this.party.team.some(c => c.isAlive() && c.abilities.includes("eagle_eye"));
    const clickCritMult = clickCb.perfectKillActive ? 3 : 2;
    if (hasLuckyStrike && this.rng() < LUCKY_STRIKE_CHANCE) {
      damage *= LUCKY_STRIKE_MULTIPLIER;
      this.addLog(`Lucky Strike: ${damage.toFixed(1)} damage (a ${LUCKY_STRIKE_CHANCE * 100}% chance).`);
    } else if (hasEagleEye && this.rng() < EAGLE_EYE_CHANCE) {
      damage *= clickCritMult;
      this.addLog(`Eagle Eye: ${damage.toFixed(1)} damage (a ${EAGLE_EYE_CHANCE * 100}% chance).`);
    } else {
      this.addLog(`You strike for ${damage.toFixed(1)}.`);
    }
    this.enemy.hp -= damage;
    if (this.enemy.hp <= 0) this.onEnemyDeath();
    return this.respond();
  }

  /** Equips the loot item at the given pool index, routing it to the best party recipient. Returns serialized JSON. */
  equipLoot(idx: number): string {
    if (idx < 0 || idx >= this.lootPool.length) return this.respond();
    const item = this.lootPool.splice(idx, 1)[0];
    const target = this.bestRecipient(item);
    const old = target.equipItem(item);
    target.recomputeSetBonuses();
    this.lifetimeLoot += 1;
    this.addLog(`${target.name} equips ${item.getName()}.`);
    if (old) this.disposeItem(old);
    this._lootCache = null;
    this.partyVersion++;
    this.checkAchievements();
    return this.respond();
  }

  /** Equips a loot item onto a specific character. Displaced item returns to the loot pool. Returns serialized JSON. */
  equipLootOnChar(charIdx: number, lootIdx: number): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    if (lootIdx < 0 || lootIdx >= this.lootPool.length) return this.respond();
    const item = this.lootPool.splice(lootIdx, 1)[0];
    const old = char.equipItem(item);
    char.recomputeSetBonuses();
    this.lifetimeLoot += 1;
    this.addLog(`${char.name} equips ${item.getName()}.`);
    if (old) this.lootPool.push(old);
    this._lootCache = null;
    this.partyVersion++;
    this.checkAchievements();
    return this.respond();
  }

  /** Removes a gear item from a character's slot. Prefers the stash; falls back to loot pool. Returns serialized JSON. */
  unequipGear(charIdx: number, slot: string): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    const canStash = this.gearStash.length < this.stashMax;
    const canLoot = this.lootPool.length < this.lootMax;
    if (!canStash && !canLoot) return this.respond();
    const item = char.unequipItem(slot as Slot);
    if (!item) return this.respond();
    char.recomputeSetBonuses();
    if (canStash) {
      this.gearStash.push(item);
      this._stashCache = null;
    } else {
      this.lootPool.push(item);
      this._lootCache = null;
    }
    this.partyVersion++;
    this.addLog(`${char.name} unequips ${item.getName()}.`);
    return this.respond();
  }

  /** Equips a stash item onto a character; the displaced item returns to the stash (or loot pool as fallback). Returns serialized JSON. */
  equipFromStash(charIdx: number, stashIdx: number): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    if (stashIdx < 0 || stashIdx >= this.gearStash.length) return this.respond();
    const item = this.gearStash.splice(stashIdx, 1)[0];
    const old = char.equipItem(item);
    char.recomputeSetBonuses();
    this._stashCache = null;
    this.partyVersion++;
    this.addLog(`${char.name} equips ${item.getName()} from the stash.`);
    if (old) {
      if (this.gearStash.length < this.stashMax) {
        this.gearStash.push(old);
      } else if (this.lootPool.length < this.lootMax) {
        this.lootPool.push(old);
        this._lootCache = null;
      } else {
        this.earnGold(old.sellValue);
        this.lifetimeSold += 1;
        this.addLog(`Sold ${old.getName()} for ${old.sellValue}g.`);
      }
    }
    return this.respond();
  }

  /** Moves a loot pool item into the stash. No-op if stash is full or not unlocked. Returns serialized JSON. */
  stashLoot(lootIdx: number): string {
    if (lootIdx < 0 || lootIdx >= this.lootPool.length) return this.respond();
    if (this.gearStash.length >= this.stashMax) return this.respond();
    const item = this.lootPool.splice(lootIdx, 1)[0];
    this.gearStash.push(item);
    this._lootCache = null;
    this._stashCache = null;
    this.addLog(`${item.getName()} moved to stash.`);
    return this.respond();
  }

  /** Sells a stash item at the given index for its sell value. Returns serialized JSON. */
  sellFromStash(stashIdx: number): string {
    if (stashIdx < 0 || stashIdx >= this.gearStash.length) return this.respond();
    const item = this.gearStash.splice(stashIdx, 1)[0];
    this.earnGold(item.sellValue);
    this.lifetimeSold += 1;
    this._stashCache = null;
    this.addLog(`Sold ${item.getName()} for ${item.sellValue}g.`);
    this.checkAchievements();
    return this.respond();
  }

  /** Equips every item in the loot pool that is an upgrade; sells the rest. Returns serialized JSON. */
  equipAll(): string {
    for (const item of this.lootPool) {
      const target = this.bestRecipient(item);
      const current = this.slotToCompare(target, item);
      const netGain = gearPower(item.stats) - (current ? gearPower(current.stats) : 0);
      if (netGain > 0) {
        const old = target.equipItem(item);
        this.lifetimeLoot += 1;
        this.addLog(`${target.name} equips ${item.getName()}.`);
        if (old) this.disposeItem(old);
      } else {
        this.earnGold(item.sellValue);
        this.lifetimeSold += 1;
        this.addLog(`Sold ${item.getName()} for ${item.sellValue}g.`);
      }
    }
    this.lootPool = [];
    for (const char of this.party.team) char.recomputeSetBonuses();
    this._lootCache = null;
    this.partyVersion++;
    this.checkAchievements();
    return this.respond();
  }

  /** Sells every item in the loot pool. Returns serialized JSON. */
  sellAll(): string {
    const count = this.lootPool.length;
    for (const item of this.lootPool) {
      this.earnGold(item.sellValue);
      this.addLog(`Sold ${item.getName()} for ${item.sellValue}g.`);
    }
    this.lootPool = [];
    this.lifetimeSold += count;
    this._lootCache = null;
    this.checkAchievements();
    return this.respond();
  }

  /** Sells the loot item at the given pool index for its sell value. Returns serialized JSON. */
  sellLoot(idx: number): string {
    if (idx < 0 || idx >= this.lootPool.length) return this.respond();
    const item = this.lootPool.splice(idx, 1)[0];
    const isDivine = item.quality === "divine";
    this.earnGold(item.sellValue);
    this.lifetimeSold += 1;
    this._lootCache = null;
    this.addLog(`Sold ${item.getName()} for ${item.sellValue}g.`);
    if (isDivine) this.lifetimeDivineSold = 1;
    this.checkAchievements();
    return this.respond();
  }

  /** Equips an artifact instance from the inventory into a character's artifact slot. Displaced instance returns to inventory. */
  equipArtifact(charIdx: number, slotIdx: number, invIdx: number): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    if (slotIdx < 0 || slotIdx >= 3) return this.respond();
    if (invIdx < 0 || invIdx >= this.artifactInventory.length) return this.respond();
    const existing = char.artifactSlots[slotIdx];
    const instance = this.artifactInventory.splice(invIdx, 1)[0];
    char.artifactSlots[slotIdx] = instance;
    if (existing) this.artifactInventory.push(existing);
    this._artifactInvCache = null;
    this.partyVersion++;
    const label = instance.level > 0 ? `${ARTIFACT_DEFS[instance.id].name} +${instance.level}` : ARTIFACT_DEFS[instance.id].name;
    this.addLog(`${char.name} equips ${label}.`);
    return this.respond();
  }

  /** Unequips an artifact instance from a character's slot back into the shared inventory. */
  unequipArtifact(charIdx: number, slotIdx: number): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    if (slotIdx < 0 || slotIdx >= 3) return this.respond();
    const instance = char.artifactSlots[slotIdx];
    if (!instance) return this.respond();
    char.artifactSlots[slotIdx] = null;
    this.artifactInventory.push(instance);
    this._artifactInvCache = null;
    this.partyVersion++;
    this.addLog(`${char.name} unequips ${ARTIFACT_DEFS[instance.id].name}.`);
    return this.respond();
  }

  private fuelArtifact(target: ArtifactInstance, fuelInvIdxs: number[], excludeIdx: number): boolean {
    const valid = fuelInvIdxs.every(
      fi => fi !== excludeIdx && fi >= 0 && fi < this.artifactInventory.length && this.artifactInventory[fi].id === target.id
    );
    if (!valid) return false;
    const totalUnits = fuelInvIdxs.reduce((sum, fi) => sum + artifactFuelValue(this.artifactInventory[fi].level), 0);
    // Remove fuel from highest index first to avoid index shifting
    for (const fi of [...fuelInvIdxs].sort((a, b) => b - a)) this.artifactInventory.splice(fi, 1);
    target.fuel += totalUnits;
    while (target.fuel >= artifactUpgradeCost(target.level)) {
      target.fuel -= artifactUpgradeCost(target.level);
      target.level += 1;
      this.addLog(`✨ ${ARTIFACT_DEFS[target.id].name} rises to +${target.level}.`);
    }
    return true;
  }

  /** Adds fuel from inventory artifacts to a target inventory artifact; levels up on threshold with overflow cascade. */
  addFuelToArtifact(targetInvIdx: number, fuelInvIdxs: number[]): string {
    if (targetInvIdx < 0 || targetInvIdx >= this.artifactInventory.length) return this.respond();
    this.fuelArtifact(this.artifactInventory[targetInvIdx], fuelInvIdxs, targetInvIdx);
    this._artifactInvCache = null;
    return this.respond();
  }

  /** Adds fuel from inventory artifacts to an equipped artifact; levels up on threshold with overflow cascade. */
  addFuelToEquippedArtifact(charIdx: number, slotIdx: number, fuelInvIdxs: number[]): string {
    const char = this.party.team[charIdx];
    if (!char || slotIdx < 0 || slotIdx >= 3) return this.respond();
    const target = char.artifactSlots[slotIdx];
    if (!target) return this.respond();
    this.fuelArtifact(target, fuelInvIdxs, -1);
    this._artifactInvCache = null;
    this.partyVersion++;
    return this.respond();
  }

  /** Sells an equipped artifact directly from a character slot, granting gold. */
  private sellArtifactInstance(inst: ArtifactInstance): void {
    const value = artifactSellValue(inst.id, inst.level);
    this.earnGold(value);
    this.addLog(`Sold ${ARTIFACT_DEFS[inst.id].name}${inst.level > 0 ? ` +${inst.level}` : ""} for ${value}g.`);
  }

  sellEquippedArtifact(charIdx: number, slotIdx: number): string {
    const char = this.party.team[charIdx];
    if (!char || slotIdx < 0 || slotIdx >= 3) return this.respond();
    const inst = char.artifactSlots[slotIdx];
    if (!inst) return this.respond();
    char.artifactSlots[slotIdx] = null;
    this.sellArtifactInstance(inst);
    this.partyVersion++;
    return this.respond();
  }

  /** Sells an artifact instance from the inventory for gold (sell value scales with level). */
  sellArtifact(invIdx: number): string {
    if (invIdx < 0 || invIdx >= this.artifactInventory.length) return this.respond();
    this.sellArtifactInstance(this.artifactInventory.splice(invIdx, 1)[0]);
    this._artifactInvCache = null;
    return this.respond();
  }

  /** Purchases one level of the specified upgrade for a character, deducting gold. Returns serialized JSON. */
  buyUpgrade(charName: string, upgradeType: string): string {
    if (!(upgradeType in UPGRADE_BASES)) return this.respond();
    const ut = upgradeType as UpgradeType;
    const cost = this.upgradeCost(charName, ut);
    if (this.gold < cost) {
      this.addLog("Not enough gold.");
      return this.respond();
    }
    this.gold -= cost;
    this.upgrades[charName][ut] += 1;
    this.lifetimeUpgradesBought += 1;
    const char = this.party.team.find((c) => c.name === charName);
    if (!char) return this.respond();
    applyUpgradeStatEffect(char, ut);
    this._upgradesCache = null;
    this.partyVersion++;
    this.addLog(`${charName}: ${ut} upgraded.`);
    return this.respond();
  }

  /** Attack multiplier applied to boss/elite after the effective enrage trigger.
   *  Both trigger and step shrink by 1s per 5 dungeon floors, each floored at 5s. */
  get bossEnrageMult(): number {
    const reduction = Math.floor(this.fightFloor / 5);
    const trigger = Math.max(BOSS_ENRAGE_TRIGGER_MIN, BOSS_ENRAGE_TRIGGER - reduction);
    const step    = Math.max(BOSS_ENRAGE_STEP_MIN,    BOSS_ENRAGE_STEP    - reduction);
    if (this.bossEncounterTime < trigger) return 1.0;
    const stacks = Math.floor((this.bossEncounterTime - trigger) / step) + 1;
    return 1.5 ** stacks;
  }

  /** The floor of the fight on screen: a rush boss's in a rush, else the run's. */
  get fightFloor(): number {
    return this.rush ? this.rush.start + this.rush.bosses : this.dungeonLevel;
  }

  get rushUnlocked(): boolean {
    return this.dungeonIndex >= RUSH_UNLOCK_DUNGEON_INDEX;
  }

  /** The most renown this run's rushes can pay, at its deepest floor so far. */
  get rushRenownCap(): number {
    if (this.highestLevel < PRESTIGE_UNLOCK_LEVEL) return 0;
    return Math.floor(this.prestigePointsPreview() / RUSH_RENOWN_SHARE);
  }

  /** Unlocked, and this run has been deep enough to Return to Town. */
  get rushReady(): boolean {
    return this.rushUnlocked && this.highestLevel >= PRESTIGE_UNLOCK_LEVEL && !this.needsHeroCreation;
  }

  /** Sets the run aside and calls the first boss, with the party at full HP. */
  startRush(): string {
    if (this.rush || !this.rushReady) return this.respond();
    this.rush = {
      start: Math.max(1, this.highestLevel - RUSH_START_BELOW),
      bosses: 0, renown: 0, items: 0, runes: 0,
      held: {
        enemy: this.enemy,
        encounterTime: this.bossEncounterTime,
        health: this.party.team.map(c => c.health / c.maxHealth),
        effects: this.activeEffects,
        cooldowns: { ...this.skillCooldowns },
        lastStandUsed: this.lastStandUsedThisFloor,
      },
    };
    for (const c of this.party.team) c.health = c.maxHealth;
    this.activeEffects = {};
    this.lastStandUsedThisFloor = false;
    this.bossEncounterTime = 0;
    this.enemy = this.nextRushBoss();
    this.addLog("Boss rush. Your run waits where you left it.");
    return this.respond();
  }

  leaveRush(): string {
    this.endRush("You left the rush");
    return this.respond();
  }

  private nextRushBoss(): Enemy {
    const floor = this.fightFloor;
    return generateBoss(floor, this.dungeonIndex, this.party.team.length, floor % 5 === 4, this.rng);
  }

  /** Puts the run back as it was. Rewards already won stay. */
  private endRush(how: string): void {
    const rush = this.rush;
    if (!rush) return;
    this.rush = null;
    const { held } = rush;
    this.enemy = held.enemy;
    this.bossEncounterTime = held.encounterTime;
    this.activeEffects = held.effects;
    this.lastStandUsedThisFloor = held.lastStandUsed;
    // A skill used in the rush stays used; rush kills don't hurry the run's cooldowns.
    for (const [id, left] of Object.entries(held.cooldowns)) {
      this.skillCooldowns[id] = Math.max(left, this.skillCooldowns[id] ?? 0);
    }
    this.party.team.forEach((c, i) => { c.health = c.maxHealth * (held.health[i] ?? 1); });
    const n = (v: number, one: string, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;
    this.pendingRushReport = `${how} after ${n(rush.bosses, "boss", "bosses")}: +${rush.renown} renown, ${n(rush.items, "item")}, ${n(rush.runes, "rune")}.`;
    this.addLog(this.pendingRushReport);
  }

  /**
   * A rush boss falls. No XP or gold, and each boss number pays only once a run,
   * so rushing again and again can't be farmed.
   */
  private onRushBossDeath(): void {
    const rush = this.rush!;
    const floor = this.fightFloor;
    rush.bosses += 1;
    this.bossEncounterTime = 0;
    for (const bag of [this.activeEffects, this.skillCooldowns]) {
      for (const key of Object.keys(bag)) {
        bag[key] -= 1;
        if (bag[key] <= 0) delete bag[key];
      }
    }
    if (rush.bosses > this.rushBest.bosses) this.rushBest = { bosses: rush.bosses, floor, dungeon: this.dungeonIndex + 1 };
    this.addLog(`${this.enemy.name} falls.`);
    this.autoCastSkill();
    this.healAfterKill();

    if (rush.bosses > this.rushPaid) {
      this.rushPaid = rush.bosses;
      this.lifetimeBossKills += 1;
      this.runAutoSeller();
      this.runAutoEquip();
      if (this.lootPool.length < this.lootMax && this.rng() < this.dropChanceBreakdown().total) {
        // Gear is never better than the run has reached.
        const drop = randomSetDrop(Math.min(floor, this.highestLevel) + this.dungeonIndex * 5, this.rng);
        this.lootPool.push(drop);
        rush.items += 1;
        if (drop.quality === "divine") this.lifetimeDivine = 1;
        else if (QUAL.indexOf(drop.quality as typeof QUAL[number]) >= QUAL.indexOf("legendary")) this.lifetimeLegendary = 1;
        this.addLog(`Dropped: ${drop.getName()}.`);
      }
      if (this.guildLevel("rune_forge") >= 1 && this.rng() < BOSS_RUNE_CHANCE) {
        this.dropRandomLesserRune("Boss", BOSS_RUNE_CHANCE);
        rush.runes += 1;
      }
      this._lootCache = null;
    }
    // Renown is counted apart from the drops: climbing further raises the cap.
    if (rush.bosses % RUSH_BOSSES_PER_RENOWN === 0 &&
        this.rushRenown < Math.min(this.rushRenownCap, rush.bosses / RUSH_BOSSES_PER_RENOWN)) {
      this.rushRenown += 1;
      this.prestigePoints += 1;
      rush.renown += 1;
      this.addLog(`Boss rush: ${rush.bosses} bosses. +1 renown.`);
    }
    if (this.hasSetEffect("cooldown_reset")) this.skillCooldowns = {};
    this.enemy = this.nextRushBoss();
    this.checkAchievements();
  }

  /** Calculates how many prestige points the player would earn if they prestiged right now. */
  prestigePointsPreview(): number {
    return 1 + Math.floor(Math.max(0, this.highestLevel - PRESTIGE_UNLOCK_LEVEL) / FLOORS_PER_RENOWN);
  }

  /** Advances to the next dungeon, leaving companions behind as idle earners. Returns serialized JSON. */
  venture(): string {
    if (this.highestLevel < ventureUnlockLevel(this.dungeonIndex)) return this.respond();
    this.endRush("You left the rush");
    this.rushPaid = 0;
    this.rushRenown = 0;

    const companions = this.party.team.slice(1);
    this.idleGoldRate += companions.reduce((sum, c) => sum + this.effectiveDps(c), 0) * IDLE_GOLD_RATE;

    this.dungeonIndex += 1;
    this.prestigePoints = 0;
    // Reset all prestige upgrades except guild_hall_access (keep the gateway unlock)
    const hadGuildHall = (this.prestigeUpgrades["guild_hall_access"] ?? 0) > 0;
    this.prestigeUpgrades = {};
    if (hadGuildHall) this.prestigeUpgrades["guild_hall_access"] = 1;
    this.autoSellQualities = [];
    this.skillCooldowns = {};
    this.activeEffects = {};

    const leadName = this.party.team[0].name;
    const leadClass = this.party.team[0].characterClass;
    const newLead = new Character(leadName, leadClass, 1);
    // Artifacts and runes outlast a run here as they do in Return to Town. The lead
    // keeps their artifacts; what companions carried, and every socketed rune, comes back.
    newLead.artifactSlots = [...this.party.team[0].artifactSlots];
    for (const c of this.party.team) {
      this.runeInventory.push(...Object.values(c.runes).filter((r): r is Rune => !!r));
    }
    for (const c of companions) {
      this.artifactInventory.push(...c.artifactSlots.filter((s): s is ArtifactInstance => s !== null));
    }
    this._artifactInvCache = null;

    this.party.team = [newLead];
    this.upgrades = { [leadName]: { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 } };
    this.lifetimeBestLevel = Math.max(this.lifetimeBestLevel, this.highestLevel);
    this.lifetimeKills += this.kills;
    this.lifetimeDeaths += this.deaths;
    this.gold = 0;
    this.dungeonLevel = 1;
    this.kills = 0;
    this.floorKills = 0;
    this.bossEncounterTime = 0;
    this.deaths = 0;
    this.highestLevel = 1;
    this.checkpointLevel = 1;
    this.deathFloors = {};
    this.lootPool = [];
    this.gearStash = [];
    this.log = [];
    this.enemy = generateEnemy(1, this.dungeonIndex, this.rng);
    this._lootCache = null;
    this._stashCache = null;
    this._upgradesCache = null;
    this.partyVersion++;

    const shardsEarned = Math.floor(this.totalPrestiges / 10);
    if (shardsEarned > 0) {
      this.constellationShards += shardsEarned;
      this.addLog(`✦ +${shardsEarned} soul shard${shardsEarned !== 1 ? "s" : ""} from a constellation reward.`);
    }
    this.addLog(`You venture into dungeon ${this.dungeonIndex + 1}. Idle income: ${this.idleGoldRate.toFixed(1)} gold a second.`);
    return this.respond();
  }

  /** Unlocks or upgrades a constellation node. First call = level 1, subsequent calls increment level up to maxLevel. */
  unlockConstellationNode(nodeId: string): string {
    const def = CONSTELLATION_NODE_DEFS[nodeId];
    if (!def) return this.respond();
    const currentLevel = this.constellationNodeLevels.get(nodeId) ?? 0;
    if (currentLevel >= def.maxLevel) return this.respond();
    const isAccessible = def.isStart ||
      def.connections.some(c => (this.constellationNodeLevels.get(c) ?? 0) >= 1);
    if (!isAccessible) return this.respond();
    if (this.constellationShards < def.cost) return this.respond();
    this.constellationShards -= def.cost;
    this.constellationNodeLevels.set(nodeId, currentLevel + 1);
    this._cbCache = null;
    return this.respond();
  }

  /** Resets all constellation nodes, refunding shards (level × cost per node) minus a 10-shard fee. */
  respecConstellation(): string {
    if (this.constellationShards < 10) return this.respond();
    let spent = 0;
    for (const [id, level] of this.constellationNodeLevels) {
      spent += (CONSTELLATION_NODE_DEFS[id]?.cost ?? 0) * level;
    }
    this.constellationShards += spent - 10;
    this.constellationNodeLevels.clear();
    this._cbCache = null;
    return this.respond();
  }

  /** Applies the Last Stand effect for any hero at 0 HP if the keystone is active and not yet used this floor. */
  applyLastStandIfActive(): void {
    const cb = this.constellationBonuses;
    if (!cb.lastStandActive || this.lastStandUsedThisFloor) return;
    for (const c of this.party.team) {
      if (c.health <= 0) {
        c.health = 1;
        this.lastStandUsedThisFloor = true;
        this.addLog(`✦ Last Stand: ${c.name} survives at 1 HP.`);
        return;
      }
    }
  }

  /** Resets the current run, awards prestige points, and rebuilds the party from prestige upgrades. Returns serialized JSON. */
  /** A Quartermaster item's price: its multiple of a boss's gold at your deepest floor (#15). */
  consumablePrice(id: string): number {
    const def = CONSUMABLE_DEFS[id as ConsumableId];
    return def ? Math.ceil(bossGoldReward(this.highestLevel, this.dungeonIndex) * def.priceBossGold) : Infinity;
  }

  /** Buys a Quartermaster item. Lasting items stack by extending their duration. */
  buyConsumable(id: string): string {
    const def = CONSUMABLE_DEFS[id as ConsumableId];
    if (!def || !(this.prestigeUpgrades["guild_hall_access"] > 0)) return this.respond();
    const price = this.consumablePrice(id);
    if (this.gold < price) {
      this.addLog(`Not enough gold for a ${def.name.toLowerCase()}: it costs ${formatGold(price)}.`);
      return this.respond();
    }
    this.gold -= price;
    if (id === "healing_potion") {
      for (const c of this.party.team) if (c.isAlive()) c.health = c.maxHealth;
      this.addLog(`Healing potion: every living hero is back to full HP.`);
      return this.respond();
    }
    const add = def.kills ?? def.bosses ?? 0;
    const left = (this.consumableCharges[id as ConsumableId] ?? 0) + add;
    this.consumableCharges[id as ConsumableId] = left;
    this.addLog(`${def.name}: ${def.effect.replace(/\.$/, "")} (${left} ${def.kills ? "kills" : "bosses"} left).`);
    return this.respond();
  }

  /** What enchanting a hero's item costs: rises with each enchant that item has had (#15). */
  enchantPrice(charIdx: number, slot: string): number {
    const item = this.party.team[charIdx]?.inventory.slots[slot as Slot];
    if (!item) return Infinity;
    return Math.ceil(bossGoldReward(this.highestLevel, this.dungeonIndex) * ENCHANT_PRICE_BOSS_GOLD * ENCHANT_PRICE_GROWTH ** item.enchantCount);
  }

  /** Enchants a hero's equipped item, replacing any enchant it had. Needs the Guild Hall. */
  enchantGear(charIdx: number, slot: string): string {
    const char = this.party.team[charIdx];
    const item = char?.inventory.slots[slot as Slot];
    if (!char || !item || !(this.prestigeUpgrades["guild_hall_access"] > 0)) return this.respond();
    const price = this.enchantPrice(charIdx, slot);
    if (this.gold < price) {
      this.addLog(`Not enough gold to enchant ${item.getName()}: it costs ${formatGold(price)}.`);
      return this.respond();
    }
    this.gold -= price;
    const enchanted = item.withEnchant(rollEnchant(item, this.rng));
    char.replaceItem(slot as Slot, enchanted);
    this.partyVersion++;
    const was = item.enchant ? `, replacing ${enchantLabel(item.enchant)}` : "";
    this.addLog(`${char.name}'s ${item.getName()} is enchanted: ${enchantLabel(enchanted.enchant!)}${was}.`);
    return this.respond();
  }

  /** Every Quartermaster item, priced and with what's left, for the live snapshot. */
  consumableViews(): ConsumableView[] {
    return (Object.keys(CONSUMABLE_DEFS) as ConsumableId[]).map((id) => {
      const def = CONSUMABLE_DEFS[id];
      return {
        id, name: def.name, icon: def.icon, effect: def.effect,
        price: this.consumablePrice(id),
        charges: this.consumableCharges[id] ?? 0,
        unit: def.kills ? "kills" : def.bosses ? "bosses" : null,
      };
    });
  }

  /**
   * What Return to Town keeps and what starts over, in plain words (#58,
   * bible §5.5 "the world outlives the character"). Each entry is checked
   * against prestige() in tests/return-to-town.test.ts, so keep them in step.
   */
  returnToTownSummary(): { renown: number; keep: SummaryLine[]; reset: SummaryLine[]; nextRenownFloor: number; best: number } {
    const lead = this.party.team[0];
    const hasSocketedRunes = this.party.team.some(c => Object.values(c.runes).some(Boolean));
    const companionSlots = [2, 3, 4, 5, 6].filter(n => (this.prestigeUpgrades[`party_slot_${n}`] ?? 0) > 0).length;
    const keep: SummaryLine[] = [
      { key: "renown", label: "Renown, and every upgrade bought with it" },
      ...(Object.keys(this.guildUpgrades).length ? [{ key: "guild", label: "The Guild Hall and its upgrades" }] : []),
      ...(this.constellationNodeLevels.size ? [{ key: "constellations", label: "Your constellations" }] : []),
      ...(this.dungeonIndex > 0 ? [{ key: "dungeon", label: `Dungeon ${this.dungeonIndex + 1}: you start there again` }] : []),
      ...(hasSocketedRunes || this.runeInventory.length ? [{ key: "runes", label: "Socketed runes and your spare runes" }] : []),
      ...(this.artifactInventory.length || this.party.team.some(c => c.artifactSlots.some(Boolean))
        ? [{ key: "artifacts", label: "Artifacts" }] : []),
      ...(this.gearStash.length ? [{ key: "stash", label: "Gear in the stash" }] : []),
      ...(companionSlots ? [{ key: "companions", label: `Your companion${companionSlots > 1 ? "s" : ""}, at level 1` }] : []),
      { key: "records", label: "Feats, titles and lifetime records" },
    ];
    const reset: SummaryLine[] = [
      { key: "floor", label: "Floor progress: you start at floor 1" },
      { key: "levels", label: `Hero levels${lead ? ` (${lead.name} is level ${lead.level})` : ""}` },
      { key: "gear", label: "Equipped gear and unclaimed loot" },
      { key: "upgrades", label: "Gold upgrades" },
      { key: "gold", label: `Gold: you start again from ${startingGoldForLevel(this.prestigeUpgrades["starting_gold"] ?? 0).toLocaleString("en-US")}` },
      ...(this.autoSellQualities.length ? [{ key: "autosell", label: "Auto-sell choices" }] : []),
      ...(Object.values(this.consumableCharges).some(n => (n ?? 0) > 0)
        ? [{ key: "consumables", label: "Quartermaster items still in effect" }] : []),
    ];
    return { renown: this.prestigePointsPreview(), keep, reset, nextRenownFloor: nextRenownFloor(this.highestLevel), best: this.highestLevel };
  }

  prestige(): string {
    this.doPrestige();
    return this.respond();
  }

  private doPrestige(): void {
    if (this.highestLevel < PRESTIGE_UNLOCK_LEVEL) return;
    this.endRush("You left the rush");
    this.rushPaid = 0;
    this.rushRenown = 0;
    const earned = this.prestigePointsPreview();

    this.lifetimeKills += this.kills;
    this.lifetimeDeaths += this.deaths;
    this.lifetimeBestLevel = Math.max(this.lifetimeBestLevel, this.highestLevel);
    this.totalPrestiges += 1;
    this.prestigePoints += earned;

    const leadName = this.party.team[0].name;
    const leadClass = this.party.team[0].characterClass;

    // Preserve socketed runes, locked slots, and artifact slots — re-applied after new characters are created
    const savedRunes = new Map(this.party.team.map(c => [c.name, { ...c.runes }]));
    const savedLockedSlots = new Map(this.party.team.map(c => [c.name, new Set(c.lockedSlots)]));
    const savedArtifactSlots = new Map(this.party.team.map(c => [c.name, [...c.artifactSlots]]));
    const savedArtifactInventory = [...this.artifactInventory];

    this.dungeonLevel = 1;
    this.kills = 0;
    this.floorKills = 0;
    this.bossEncounterTime = 0;
    this.deaths = 0;
    this.highestLevel = 1;
    this.checkpointLevel = 1;
    this.autoSellQualities = [];
    this.lootPool = [];
    this.log = [];
    this.deathFloors = {};
    this.enemy = generateEnemy(1, this.dungeonIndex, this.rng);
    this.skillCooldowns = {};
    this.activeEffects = {};
    this.consumableCharges = {};

    this.party.team = [];
    this.upgrades = {};
    const lead = new Character(leadName, leadClass, 1);
    this.party.addPlayer(lead);
    this.upgrades[leadName] = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
    this._lootCache = null;
    this._upgradesCache = null;
    this.partyVersion++;

    for (let slot = 2; slot <= 6; slot++) {
      if ((this.prestigeUpgrades[`party_slot_${slot}`] ?? 0) > 0) {
        const cls = this.prestigePartyClasses[`slot_${slot}`] ?? "fighter";
        const n = companionName(cls, slot - 2, this.party.team[0].name);
        this.party.addPlayer(new Character(n, cls, 1));
        this.upgrades[n] = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
      }
    }

    const xpStacks = this.prestigeUpgrades["xp_bonus"] ?? 0;
    for (const c of this.party.team) {
      c.xpMultiplier += XP_BONUS_PER_LEVEL * xpStacks;
      const runes = savedRunes.get(c.name) ?? {};
      for (const [slot, rune] of Object.entries(runes)) {
        if (rune) c.applyRune(slot as Slot, rune);
      }
      const locked = savedLockedSlots.get(c.name);
      if (locked) c.lockedSlots = locked;
      const slots = savedArtifactSlots.get(c.name);
      if (slots) c.artifactSlots = slots;
    }
    this.artifactInventory = savedArtifactInventory;

    this.gold = startingGoldForLevel(this.prestigeUpgrades["starting_gold"] ?? 0);

    this.addLog(`Back in town after run ${this.totalPrestiges}. +${earned} renown.`);
    this.checkAchievements();
  }

  /** Hard-resets all progress and records the lead hero in the Hall of Fame. Requires dungeonIndex >= 1. */
  retireHero(): string {
    if (this.dungeonIndex < 1) return this.respond();
    this.endRush("You left the rush");
    this.rushPaid = 0;
    this.rushRenown = 0;

    const lead = this.party.team[0];
    const score = lead.level + this.dungeonIndex * 100 + this.totalPrestiges * 25;
    const hero: RetiredHero = {
      name: lead.name,
      characterClass: lead.characterClass,
      level: lead.level,
      highestFloor: Math.max(this.lifetimeBestLevel, this.highestLevel),
      dungeonIndex: this.dungeonIndex,
      prestigeCount: this.totalPrestiges,
      score,
      retiredOn: new Date().toISOString().slice(0, 10),
    };
    this.retiredHeroes.push(hero);
    this.retirementCount += 1;

    // Accumulate lifetime counters before wipe
    this.lifetimeKills += this.kills;
    this.lifetimeDeaths += this.deaths;
    this.lifetimeBestLevel = Math.max(this.lifetimeBestLevel, this.highestLevel);

    // Apply legacy unlocks for this retirement milestone
    const unlock = LEGACY_UNLOCKS[this.retirementCount];
    if (unlock) {
      for (const cls of unlock.classes) this.unlockedHeroClasses.add(cls);
      this.legacyTitles.add(unlock.title);
      this._titlesCache = null;
      if (unlock.avatar) this.earnedAvatars.add(unlock.avatar);
      if (unlock.border) this.earnedBorders.add(unlock.border);
    }

    // Preserve account-wide constellation access across retirement
    const savedConstellationAccess = this.guildLevel("constellation_access");

    // Hard reset — wipe everything except permanents
    this.kills = 0;
    this.deaths = 0;
    this.dungeonLevel = 1;
    this.highestLevel = 1;
    this.floorKills = 0;
    this.checkpointLevel = 1;
    this.gold = 0;
    this.lootPool = [];
    this.log = [];
    this.deathFloors = {};
    this.dungeonIndex = 0;
    this.idleGoldRate = 0;
    this.prestigePoints = 0;
    this.totalPrestiges = 0;
    this.prestigeUpgrades = {};
    this.prestigePartyClasses = {};
    this.guildUpgrades = savedConstellationAccess > 0 ? { constellation_access: savedConstellationAccess } : {};
    this.runeInventory = [];
    this.artifactInventory = [];
    this.gearStash = [];
    this.autoSellQualities = [];
    this.autoEquipEnabled = true;
    this.autoSellEnabled = true;
    this.autoUpgradeEnabled = true;
    this.skillCooldowns = {};
    this.activeEffects = {};
    this.killStreak = 0;
    this.bossEncounterTime = 0;
    this.party.team = [];
    this.upgrades = {};

    // Mark that a new hero must be created before gameplay resumes
    this.needsHeroCreation = true;
    this.enemy = generateEnemy(1, 0, this.rng);
    this._lootCache = null;
    this._stashCache = null;
    this._artifactInvCache = null;
    this._upgradesCache = null;
    this.partyVersion++;

    return this.respond();
  }

  /** Creates a new hero after a retirement reset, clearing the needs_hero_creation flag. */
  createHeroAfterRetirement(name: string, characterClass: string): string {
    if (!this.needsHeroCreation) return this.respond();
    this.party.team = [];
    this.upgrades = {};
    const hero = new Character(name, characterClass, 1);
    this.party.addPlayer(hero);
    this.upgrades[name] = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
    this.needsHeroCreation = false;
    this.enemy = generateEnemy(1, 0, this.rng);
    this._upgradesCache = null;
    this.partyVersion++;
    this.addLog(`${name} the ${characterClass} enters the dungeon.`);
    return this.respond();
  }

  /** Purchases a Prestige Shop item, optionally specifying the companion's class for slot unlocks. Returns serialized JSON. */
  buyPrestigeUpgrade(type: string, characterClass?: string): string {
    if (!(type in PRESTIGE_SHOP_COSTS)) return this.respond();
    if (this.dungeonIndex < (PRESTIGE_DUNGEON_REQ[type] ?? 0)) return this.respond();
    if (type === "smart_seller" && !(this.prestigeUpgrades["auto_seller"] > 0)) return this.respond();
    if (type === "party_slot_3" && !(this.prestigeUpgrades["party_slot_2"] > 0)) return this.respond();
    if (type === "party_slot_4") {
      if (!(this.prestigeUpgrades["party_slot_3"] > 0)) return this.respond();
      if (!(this.guildLevel("companion_hall") >= 1)) return this.respond();
    }
    if (type === "party_slot_5") {
      if (!(this.prestigeUpgrades["party_slot_4"] > 0)) return this.respond();
      if (!(this.guildLevel("companion_hall") >= 2)) return this.respond();
    }
    if (type === "party_slot_6") {
      if (!(this.prestigeUpgrades["party_slot_5"] > 0)) return this.respond();
      if (!(this.guildLevel("companion_hall") >= 3)) return this.respond();
    }
    const oneTime = ["guild_hall_access", "auto_seller", "auto_equip", "auto_upgrade", "smart_seller", "party_slot_2", "party_slot_3", "party_slot_4", "party_slot_5", "party_slot_6"];
    if (oneTime.includes(type) && (this.prestigeUpgrades[type] ?? 0) >= 1) return this.respond();
    if (type === "stash" && (this.prestigeUpgrades["stash"] ?? 0) >= STASH_TIER_COSTS.length) return this.respond();
    const currentStacks = this.prestigeUpgrades[type] ?? 0;
    const cost = prestigeUpgradeCost(type, currentStacks);
    if (this.prestigePoints < cost) {
      this.addLog("Not enough renown.");
      return this.respond();
    }
    this.prestigePoints -= cost;
    this.prestigeUpgrades[type] = (this.prestigeUpgrades[type] ?? 0) + 1;

    const slotMatch = /^party_slot_([2-6])$/.exec(type);
    if (slotMatch) {
      const slot = parseInt(slotMatch[1], 10);
      const cls = characterClass ?? "fighter";
      this.prestigePartyClasses[`slot_${slot}`] = cls;
      const n = companionName(cls, slot - 2, this.party.team[0].name);
      const comp = new Character(n, cls, 1);
      this.party.addPlayer(comp);
      this.upgrades[n] = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
      comp.xpMultiplier += XP_BONUS_PER_LEVEL * (this.prestigeUpgrades["xp_bonus"] ?? 0);
      this._upgradesCache = null;
      this.partyVersion++;
    } else if (type === "xp_bonus") {
      for (const c of this.party.team) {
        c.xpMultiplier += XP_BONUS_PER_LEVEL;
      }
    } else if (type === "starting_gold") {
      const lvl = this.prestigeUpgrades["starting_gold"] ?? 0;
      this.gold += startingGoldForLevel(lvl) - startingGoldForLevel(lvl - 1);
    }

    this.addLog(`Hall of Renown: ${type} bought.`);
    if (type === "auto_seller") this.runAutoSeller();
    if (type === "auto_equip") this.runAutoEquip();
    if (type === "auto_upgrade") this.runAutoUpgrade();
    if (type === "smart_seller") this.syncSmartSeller();
    this.checkAchievements();
    return this.respond();
  }

  /** Toggles a quality tier in the auto-sell list, then immediately runs the auto-seller. Returns serialized JSON. */
  toggleAutoSellQuality(quality: string): string {
    const idx = this.autoSellQualities.indexOf(quality);
    if (idx === -1) {
      this.autoSellQualities.push(quality);
    } else {
      this.autoSellQualities.splice(idx, 1);
    }
    this.runAutoSeller();
    return this.respond();
  }

  /** Returns the owned stack count of a Guild Hall upgrade (0 if unowned). */
  guildLevel(type: string): number {
    return this.guildUpgrades[type] ?? 0;
  }

  /** Purchases the next stack of a Guild Hall upgrade, deducting gold. Returns serialized JSON. */
  buyGuildUpgrade(type: string): string {
    if (!(type in GUILD_HALL_COSTS)) return this.respond();
    if (this.dungeonIndex < (GUILD_HALL_DUNGEON_REQ[type] ?? 0)) return this.respond();
    const prereq = GUILD_HALL_PREREQS[type];
    if (prereq && !this.guildLevel(prereq)) return this.respond();
    const costs = GUILD_HALL_COSTS[type];
    const owned = this.guildLevel(type);
    if (owned >= costs.length) return this.respond();
    const cost = costs[owned];
    if (this.gold < cost) {
      this.addLog("Not enough gold for that Guild Hall upgrade.");
      return this.respond();
    }
    this.gold -= cost;
    this.guildUpgrades[type] = owned + 1;
    this.addLog(`Guild Hall: ${type.replace(/_/g, " ")} upgraded.`);
    this.checkAchievements();
    return this.respond();
  }

  /** Sockets a rune from the inventory into a character's gear slot. Requires Rune Forge ≥ 1.
   *  Tier 1: old rune is destroyed. Tier 2+: old rune is returned to inventory. Returns serialized JSON. */
  brandRune(charIdx: number, slot: Slot, runeId: string): string {
    if (this.guildLevel("rune_forge") < 1) return this.respond();
    const inventoryIdx = this.runeInventory.findIndex(r => r.id === runeId);
    if (inventoryIdx === -1) return this.respond();
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    const rune = this.runeInventory.splice(inventoryIdx, 1)[0];
    const old = char.applyRune(slot, rune);
    if (old && this.guildLevel("rune_forge") >= 2) {
      this.runeInventory.push(old);
    }
    this.partyVersion++;
    return this.respond();
  }

  /** Removes the rune from the given slot and returns it to the inventory. */
  unbrandRune(charIdx: number, slot: Slot): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    const old = char.removeRune(slot);
    if (old) this.runeInventory.push(old);
    this.partyVersion++;
    return this.respond();
  }

  /** Combines two lesser runes of the same type into a greater rune. Requires Rune Forge Tier 3. Returns serialized JSON. */
  combineRunes(runeId1: string, runeId2: string): string {
    const forge = this.guildLevel("rune_forge");
    if (forge < 2) return this.respond();
    const def1 = RUNE_DEFS[runeId1];
    const def2 = RUNE_DEFS[runeId2];
    if (!def1 || !def2 || def1.type !== def2.type || def1.tier !== def2.tier) return this.respond();
    const nextTier = RUNE_TIER_UP[def1.tier];
    if (!nextTier) return this.respond(); // ancient cannot be combined
    // Forge 2: lesser→greater. Forge 3: greater→flawless. Forge 4: flawless→ancient.
    if (def1.tier === "flawless" && forge < 4) return this.respond();
    if (def1.tier === "greater"  && forge < 3) return this.respond();
    const idx1 = this.runeInventory.findIndex(r => r.id === runeId1);
    if (idx1 === -1) return this.respond();
    const remaining = [...this.runeInventory];
    remaining.splice(idx1, 1);
    const idx2 = remaining.findIndex(r => r.id === runeId2);
    if (idx2 === -1) return this.respond();
    remaining.splice(idx2, 1);
    const nextId = `${def1.type}_${nextTier}`;
    const next = RUNE_DEFS[nextId];
    if (!next) return this.respond();
    this.runeInventory = remaining;
    this.runeInventory.push(next);
    this.lifetimeRunesCombined += 1;
    return this.respond();
  }

  /** Combines all combinable pairs in the inventory (lesser→greater→flawless→ancient), cascading.
   *  Requires prestige upgrade combine_all_runes and rune_forge ≥ 2. */
  combineAllRunes(): string {
    if (!(this.prestigeUpgrades["combine_all_runes"] ?? 0)) return this.respond();
    const forge = this.guildLevel("rune_forge");
    if (forge < 2) return this.respond();
    const tiersAllowed = ["lesser"];
    if (forge >= 3) tiersAllowed.push("greater");
    if (forge >= 4) tiersAllowed.push("flawless");
    let combined = 0;
    for (const tier of tiersAllowed) {
      let changed = true;
      while (changed) {
        changed = false;
        const types = [...new Set(this.runeInventory.filter(r => r.tier === tier).map(r => r.type))];
        for (const type of types) {
          const idxs = this.runeInventory.reduce<number[]>((acc, r, i) => {
            if (r.tier === tier && r.type === type) acc.push(i);
            return acc;
          }, []);
          if (idxs.length >= 2) {
            this.runeInventory.splice(idxs[1], 1);
            this.runeInventory.splice(idxs[0], 1);
            this.runeInventory.push(RUNE_DEFS[`${type}_${RUNE_TIER_UP[tier]}`]);
            this.lifetimeRunesCombined++;
            combined++;
            changed = true;
          }
        }
      }
    }
    if (combined > 0) this.addLog(`Combined ${combined} rune pair${combined === 1 ? "" : "s"}.`);
    return this.respond();
  }

  /** Sells the rune at the given inventory index for its tier's gold value. Returns serialized JSON. */
  sellRune(idx: number): string {
    if (idx < 0 || idx >= this.runeInventory.length) return this.respond();
    const rune = this.runeInventory.splice(idx, 1)[0];
    const gold = RUNE_SELL_VALUES[rune.tier] ?? 0;
    this.lifetimeRunesSold += 1;
    this.earnGold(gold);
    this.addLog(`Sold ${rune.name} for ${gold}g.`);
    return this.respond();
  }

  /** Consumes 10 ancient runes (any types) and adds one random base artifact. */
  forgeArtifactFromRunes(): string {
    const ancientIdxs: number[] = [];
    for (let i = 0; i < this.runeInventory.length && ancientIdxs.length < 10; i++) {
      if (this.runeInventory[i].tier === "ancient") ancientIdxs.push(i);
    }
    if (ancientIdxs.length < 10) return this.respond();
    for (let i = ancientIdxs.length - 1; i >= 0; i--) this.runeInventory.splice(ancientIdxs[i], 1);
    const id = ARTIFACT_DROP_POOL[Math.floor(this.rng() * ARTIFACT_DROP_POOL.length)];
    this.artifactInventory.push({ id, level: 0, fuel: 0 });
    this.addLog(`Forged ${ARTIFACT_DEFS[id]?.name ?? id} from 10 ancient runes.`);
    return this.respond();
  }

  /** Sells all runes in the inventory. Returns serialized JSON. */
  sellAllRunes(): string {
    if (this.runeInventory.length === 0) return this.respond();
    let total = 0;
    for (const rune of this.runeInventory) total += RUNE_SELL_VALUES[rune.tier] ?? 0;
    this.lifetimeRunesSold += this.runeInventory.length;
    this.runeInventory = [];
    this.earnGold(total);
    this.addLog(`Sold all runes for ${total}g.`);
    return this.respond();
  }

  /** Sets the active avatar if it has been earned. Returns serialized JSON. */
  setAvatar(id: string): string {
    if (this.earnedAvatars.has(id)) this.selectedAvatar = id;
    return this.respond();
  }

  /** Sets the active border if it has been earned. Returns serialized JSON. */
  setBorder(id: string): string {
    if (this.earnedBorders.has(id)) this.selectedBorder = id;
    return this.respond();
  }

  /** Activates a purchased combat skill for the lead character if off cooldown. Returns serialized JSON. */
  private doActivateSkill(skillId: string): boolean {
    if (!(this.guildLevel(skillId) > 0)) return false;
    const def = SKILL_DEFS[skillId];
    if (!def) return false;
    const caster = this.party.team.find(c => c.characterClass === def.class);
    if (!caster) return false;
    if ((this.skillCooldowns[skillId] ?? 0) > 0) return false;
    this.skillCooldowns[skillId] = this.skillCooldownTotal(skillId);
    if (def.durationKills > 0) this.activeEffects[skillId] = def.durationKills;
    this.lifetimeSkillActivations += 1;
    this.addLog(`${caster.name} uses ${skillId.replace("skill_", "").replace(/_/g, " ")}.`);
    if (skillId === "skill_consecrate") {
      const heal = stackedHeal(this.skillHeroes(skillId));
      for (const c of this.party.team) {
        if (c.isAlive()) c.health = Math.min(c.maxHealth, c.health + c.maxHealth * heal);
      }
      this.addLog(`Holy light — the party heals ${Math.round(heal * 100)}% of its max HP.`);
    }
    return true;
  }

  /** Heroes in the party of the skill's class; two or more strengthen it. */
  skillHeroes(skillId: string): number {
    const cls = SKILL_DEFS[skillId]?.class;
    return this.party.team.filter(c => c.characterClass === cls).length;
  }

  /** The skill's cooldown in kills, shortened by extra heroes of its class. */
  skillCooldownTotal(skillId: string): number {
    return stackedCooldown(SKILL_DEFS[skillId]?.cooldownKills ?? 0, this.skillHeroes(skillId));
  }

  /** A skill's damage multiplier, raised by extra heroes of its class. */
  private skillMult(skillId: string, mult: number): number {
    return stackedMult(mult, this.skillHeroes(skillId));
  }

  activateSkill(skillId: string): string {
    this.doActivateSkill(skillId);
    return this.respond();
  }

  /** Returns the skill id available to the lead character's class, or null if none is purchased. */
  private computeSkillAvailable(): string | null {
    if (this.party.team.length === 0) return null;
    const leadClass = this.party.team[0].characterClass;
    for (const [skillId, def] of Object.entries(SKILL_DEFS)) {
      if (this.guildLevel(skillId) > 0 && def.class === leadClass) return skillId;
    }
    return null;
  }

  /** Returns skill ids available to companions, deduped and excluding the lead's skill. */
  private computeCompanionSkillsAvailable(): string[] {
    const leadSkill = this.computeSkillAvailable();
    const seen = new Set<string>(leadSkill ? [leadSkill] : []);
    const result: string[] = [];
    for (const companion of this.party.team.slice(1)) {
      for (const [skillId, def] of Object.entries(SKILL_DEFS)) {
        if (this.guildLevel(skillId) > 0 && def.class === companion.characterClass && !seen.has(skillId)) {
          seen.add(skillId);
          result.push(skillId);
        }
      }
    }
    return result;
  }

  /** Toggles the auto-skill cycling on or off. Returns serialized JSON. */
  toggleAutoSkill(): string {
    this.autoSkillEnabled = !this.autoSkillEnabled;
    return this.respond();
  }

  /** Toggles auto-prestige and sets the minimum preview threshold. Returns serialized JSON. */
  setAutoPrestige(enabled: boolean, threshold: number): string {
    this.autoPrestigeEnabled = enabled;
    this.autoPrestigeThreshold = Math.max(1, threshold);
    return this.respond();
  }

  /** Serializes the current game state to a JSON string for the renderer. */
  respond(): string {
    // The live snapshot adds derived breakdowns for the UI (#74); saves don't.
    const dict: GameStateDict = {
      ...this.toDict(),
      dps_breakdown: this.partyDpsBreakdown(),
      loot_odds: this.lootOdds(),
      consumables: this.consumableViews(),
      ...(this.rush ? { enemy: this.enemyDict(this.enemy), monsters_left: 0 } : {}),
      ...(this.pendingRushReport ? { rush_report: this.pendingRushReport } : {}),
    };
    this.pendingRushReport = "";
    this._stateCache = dict;
    this._lastJson = JSON.stringify(dict);
    this.pendingAchievements = [];
    return this._lastJson;
  }

  /** Returns the last JSON string produced by respond(), for use by save routines without re-serializing. */
  getLastJson(): string { return this._lastJson; }

  /** The save format: state only, without the derived breakdowns `respond()` adds. */
  saveJson(): string { return JSON.stringify(this.toDict()); }

  /** Returns the GameStateDict from the most recent respond() call, or recomputes if needed. */
  getState(): GameStateDict {
    return this._stateCache ?? this.toDict();
  }

  /** Returns a plain-object snapshot of all game state, used by respond() and fromDict(). */
  toDict(): GameStateDict {
    const runEnemy = this.rush?.held.enemy ?? this.enemy;
    let rush: RushDict | undefined;
    if (this.rush) {
      const { enemy: _enemy, ...held } = this.rush.held;
      rush = { ...this.rush, held, boss: this.enemy };
    }
    return {
      ...(rush ? { rush } : {}),
      rush_paid: this.rushPaid,
      rush_renown: this.rushRenown,
      rush_best: { ...this.rushBest },
      dungeon_level: this.dungeonLevel,
      gold: this.gold,
      kills: this.kills,
      deaths: this.deaths,
      highest_level: this.highestLevel,
      monsters_left: runEnemy.isBoss ? 0 : killsForFloor(this.dungeonLevel) - this.floorKills,
      enemy: this.enemyDict(runEnemy),
      party: this.party.team.map((c) => c.toDict()),
      loot_pool: (this._lootCache !== null && this._lootCache.length === this.lootPool.length ? this._lootCache : (this._lootCache = this.lootPool.map((i) => i.toDict()))),
      upgrades: (this._upgradesCache ??= Object.fromEntries(
        Object.entries(this.upgrades).map(([name, utypes]) => [
          name,
          Object.fromEntries(
            (Object.entries(utypes) as [UpgradeType, number][]).map(([utype, lvl]) => [
              utype,
              {
                level: lvl,
                cost: this.upgradeCost(name, utype),
                effect: UPGRADE_EFFECTS[utype],
              },
            ]),
          ) as Record<UpgradeType, { level: number; cost: number; effect: number }>,
        ]),
      )),
      log: this.log,
      prestige_points: this.prestigePoints,
      lifetime_kills: this.lifetimeKills + this.kills,
      lifetime_deaths: this.lifetimeDeaths + this.deaths,
      lifetime_best_level: Math.max(this.lifetimeBestLevel, this.highestLevel),
      lifetime_enemy_kills: this.lifetimeEnemyKills,
      total_prestiges: this.totalPrestiges,
      prestige_upgrades: { ...this.prestigeUpgrades },
      prestige_party_classes: { ...this.prestigePartyClasses },
      prestige_available: this.highestLevel >= PRESTIGE_UNLOCK_LEVEL,
      prestige_points_preview: this.highestLevel >= PRESTIGE_UNLOCK_LEVEL
        ? this.prestigePointsPreview()
        : 0,
      checkpoint_level: this.checkpointLevel,
      auto_sell_qualities: [...this.autoSellQualities],
      auto_equip_enabled: this.autoEquipEnabled,
      auto_sell_enabled: this.autoSellEnabled,
      auto_upgrade_enabled: this.autoUpgradeEnabled,
      floor_kills: this.floorKills,
      dungeon_index: this.dungeonIndex,
      idle_gold_rate: this.idleGoldRate,
      venture_available: this.highestLevel >= ventureUnlockLevel(this.dungeonIndex),
      guild_upgrades: { ...this.guildUpgrades },
      death_floors: { ...this.deathFloors },
      skill_available: this.computeSkillAvailable(),
      companion_skills_available: this.computeCompanionSkillsAvailable(),
      skill_cooldowns: { ...this.skillCooldowns },
      skill_cooldown_totals: Object.fromEntries(Object.keys(SKILL_DEFS).map(id => [id, this.skillCooldownTotal(id)])),
      skill_class_counts: Object.fromEntries(Object.keys(SKILL_DEFS).map(id => [id, this.skillHeroes(id)])),
      active_effects: { ...this.activeEffects },
      run_id: this.runId,
      loot_max: this.lootMax,
      saved_at: Date.now(),
      achievements_unlocked: (this._achievementsListCache ??= [...this.achievementsUnlocked]),
      earned_title: this.earnedTitle,
      lifetime_gold: this.lifetimeGold,
      lifetime_loot: this.lifetimeLoot,
      lifetime_sold: this.lifetimeSold,
      lifetime_boss_kills: this.lifetimeBossKills,
      lifetime_legendary: this.lifetimeLegendary,
      lifetime_divine: this.lifetimeDivine,
      lifetime_divine_sold: this.lifetimeDivineSold,
      lifetime_elite_kills: this.lifetimeEliteKills,
      lifetime_runes_sold: this.lifetimeRunesSold,
      lifetime_runes_combined: this.lifetimeRunesCombined,
      lifetime_skill_activations: this.lifetimeSkillActivations,
      lifetime_upgrades_bought: this.lifetimeUpgradesBought,
      pending_achievements: this.pendingAchievements,
      rune_inventory: this.runeInventory,
      earned_titles: (this._titlesCache ??= this.computeEarnedTitles()),
      gear_stash: (this._stashCache !== null && this._stashCache.length === this.gearStash.length ? this._stashCache : (this._stashCache = this.gearStash.map(i => i.toDict()))),
      artifact_inventory: (this._artifactInvCache !== null && this._artifactInvCache.length === this.artifactInventory.length ? this._artifactInvCache : (this._artifactInvCache = this.artifactInventory.map(a => ({ id: a.id as ArtifactEffectId, level: a.level, fuel: a.fuel })))),
      kill_streak: this.killStreak,
      lifetime_best_kill_streak: this.lifetimeBestKillStreak,
      consumable_charges: { ...this.consumableCharges },
      earned_avatars: [...this.earnedAvatars],
      earned_borders: [...this.earnedBorders],
      selected_avatar: this.selectedAvatar,
      selected_border: this.selectedBorder,
      lifetime_clicks: this.lifetimeClicks,
      achievement_progress: (() => {
        const now = Date.now();
        if (now - this._achCacheTime > 1000) {
          this._achCache = Object.fromEntries(ACHIEVEMENTS.map(def => [def.id, def.getValue(this)]));
          this._achCacheTime = now;
        }
        return this._achCache;
      })(),
      achievement_progress_ts: this._achCacheTime,
      auto_prestige_enabled: this.autoPrestigeEnabled,
      auto_prestige_threshold: this.autoPrestigeThreshold,
      auto_skill_enabled: this.autoSkillEnabled,
      all_skills_unlocked: Object.keys(SKILL_DEFS).every(id => this.guildLevel(id) > 0),
      boss_enrage_time: this.bossEncounterTime,
      boss_enrage_mult: this.bossEnrageMult,
      retired_heroes: [...this.retiredHeroes],
      retirement_count: this.retirementCount,
      unlocked_hero_classes: [...this.unlockedHeroClasses],
      legacy_titles: [...this.legacyTitles],
      needs_hero_creation: this.needsHeroCreation,
      constellation_shards: this.constellationShards,
      constellation_node_levels: Object.fromEntries(this.constellationNodeLevels),
      party_version: this.partyVersion,
    };
  }

  private enemyDict(e: Enemy): EnemyDict {
    return {
      name: e.name,
      level: e.level,
      hp: Math.max(0.0, e.hp),
      max_hp: e.max_hp,
      xp_reward: e.xp_reward,
      gold_reward: e.gold_reward,
      attack_dps: e.attack_dps,
      is_boss: e.isBoss,
      is_elite: e.isElite,
    };
  }

  private computeEarnedTitles(): string[] {
    const titles: string[] = [];
    for (const def of ACHIEVEMENTS) {
      if (def.tiers) {
        for (const tier of def.tiers) {
          if (tier.reward?.type === "title" && tier.reward.title && this.achievementsUnlocked.has(`${def.id}_${tier.label}`)) {
            titles.push(tier.reward.title);
          }
        }
      } else if (def.reward?.type === "title" && def.reward.title && this.achievementsUnlocked.has(def.id)) {
        titles.push(def.reward.title);
      }
    }
    for (const t of this.legacyTitles) titles.push(t);
    return titles;
  }

  /** Sets the displayed title to any title the player has already earned, or resets to "nobody". */
  setEarnedTitle(title: string): string {
    const resolved = title === "" ? "nobody" : title;
    if (resolved === "nobody" || this.computeEarnedTitles().includes(resolved) || this.legacyTitles.has(resolved)) {
      this.earnedTitle = resolved;
    }
    return this.respond();
  }

  /** Adds gold to balance and to the lifetime-gold counter. Use this everywhere gold is earned. */
  earnGold(amount: number): void {
    this.gold += amount;
    this.lifetimeGold += amount;
  }

  /** Applies a single achievement reward to this game state. */
  private applyReward(reward?: AchievementReward): void {
    if (!reward) return;
    if (reward.type === "gold" && reward.value) this.earnGold(reward.value);
    else if (reward.type === "prestige_points" && reward.value) this.prestigePoints += reward.value;
    else if (reward.type === "title" && reward.title) this.earnedTitle = reward.title;
    else if (reward.type === "avatar" && reward.cosmetic) this.earnedAvatars.add(reward.cosmetic);
    else if (reward.type === "border" && reward.cosmetic) this.earnedBorders.add(reward.cosmetic);
  }

  /** Checks all achievements against current state; awards any newly crossed thresholds. Returns newly unlocked achievements (also queued to pendingAchievements for toast display). */
  checkAchievements(): AchievementUnlock[] {
    const newly: AchievementUnlock[] = [];
    let unlockedSomething = false;
    for (const def of ACHIEVEMENTS) {
      const val = def.getValue(this);
      if (def.tiers) {
        for (const tier of def.tiers) {
          const key = `${def.id}_${tier.label}`;
          if (!this.achievementsUnlocked.has(key) && val >= tier.threshold) {
            const hadAnyTier = def.tiers.some(t2 => this.achievementsUnlocked.has(`${def.id}_${t2.label}`));
            this.achievementsUnlocked.add(key);
            this.applyReward(tier.reward);
            unlockedSomething = true;
            const unlock: AchievementUnlock = { id: def.id, tier: tier.label, name: def.name, reward: tier.reward, wasHidden: def.hidden && !hadAnyTier };
            newly.push(unlock);
            this.pendingAchievements.push(unlock);
          }
        }
      } else {
        if (!this.achievementsUnlocked.has(def.id) && val >= 1) {
          this.achievementsUnlocked.add(def.id);
          this.applyReward(def.reward);
          unlockedSomething = true;
          const unlock: AchievementUnlock = { id: def.id, name: def.name, reward: def.reward, wasHidden: def.hidden };
          newly.push(unlock);
          this.pendingAchievements.push(unlock);
        }
      }
    }
    if (unlockedSomething) {
      this._titlesCache = null;
      this._achievementsListCache = null;
    }
    return newly;
  }

  /** Every lasting bonus on a boss's gold, multiplied together. */
  private bossGoldMult(): number {
    const partyGoldBonus = this.party.team.reduce((s, c) => s + c.goldBonus, 0);
    const goldMasteryMult = 1 + 0.20 * (this.prestigeUpgrades["gold_mastery"] ?? 0);
    const prestigeGoldMult = 1 + GOLD_BONUS_PER_LEVEL * (this.prestigeUpgrades["gold_bonus"] ?? 0);
    const partySizeMult = 1 + PARTY_GOLD_BONUS_PER_MEMBER * (this.party.team.length - 1);
    // Greed Idol: boss gold multiplier scaled by level (1 + 0.5*(level+1)); take highest
    let artifactGoldMult = 1.0;
    for (const c of this.party.team) {
      const greedSlot = c.artifactSlots.find(s => s?.id === "greed_idol");
      if (greedSlot) {
        const mult = 1 + ARTIFACT_DEFS[greedSlot.id].effectValue * (greedSlot.level + 1);
        artifactGoldMult = Math.max(artifactGoldMult, mult);
      }
    }
    const constellationGoldMult = this.constellationBonuses.goldMultiplier;
    return (1 + partyGoldBonus) * goldMasteryMult * prestigeGoldMult * partySizeMult * artifactGoldMult * constellationGoldMult;
  }

  /** The party's average DPS without skills or Quartermaster items, which run out. */
  private lastingDps(): number {
    const { activeEffects, consumableCharges } = this;
    this.activeEffects = {};
    this.consumableCharges = {};
    const dps = this.partyDpsBreakdown().average;
    this.activeEffects = activeEffects;
    this.consumableCharges = consumableCharges;
    return dps;
  }

  /** The deepest floor, no deeper than this one, whose boss the party beats without falling. */
  private awayFloor(dps: number): number {
    const size = this.party.team.length;
    const toughness = this.party.team.reduce((s, c) => s + c.maxHealth / (1 - Math.min(0.5, c.damageReduction)), 0);
    for (let floor = this.dungeonLevel; floor > 1; floor--) {
      const boss = generateBoss(floor, this.dungeonIndex, size, floor % 5 === 4, () => 0);
      const seconds = boss.max_hp / dps;
      if (seconds <= AWAY_BOSS_SECONDS && boss.attack_dps * Math.sqrt(size) * seconds < toughness) return floor;
    }
    return 1;
  }

  /**
   * Plays out time with the game closed: idle gold, and the party repeating a floor
   * it can hold at AWAY_FIGHT_RATE. It never descends, falls or uses up a boost.
   * A party with no gear deals no damage, so it brings back nothing.
   */
  applyAway(elapsedMs: number): AwayReport {
    if (this.rush && elapsedMs > RUSH_AWAY_LIMIT_MS) this.endRush("The rush ended while you were away,");
    const goldBefore = this.gold;
    this.applyOfflineProgress(elapsedMs);
    const report: AwayReport = { gold: this.gold - goldBefore, kills: 0, levels: 0, items: 0, floor: this.dungeonLevel };
    const dps = this.lastingDps();
    // A rush still under way picks up where it was: nobody fights in the gap.
    if (this.rush || elapsedMs <= 0 || dps <= 0) return report;

    const floor = this.awayFloor(dps);
    const enemy = generateEnemy(floor, this.dungeonIndex, () => 0.5);
    const boss = generateBoss(floor, this.dungeonIndex, this.party.team.length, floor % 5 === 4, () => 0);
    const perFloor = killsForFloor(floor);
    // The live game lands at most one kill per tenth of a second.
    const killSeconds = Math.max(0.1, enemy.max_hp / dps);
    const clearSeconds = perFloor * killSeconds + Math.max(0.1, boss.max_hp / dps);
    const seconds = Math.min(elapsedMs / 1000, OFFLINE_GOLD_CAP_SECONDS) * AWAY_FIGHT_RATE;
    const clears = Math.floor(seconds / clearSeconds);
    const kills = clears * perFloor + Math.min(perFloor, Math.floor((seconds - clears * clearSeconds) / killSeconds));
    if (kills === 0) return report;

    const cb = this.constellationBonuses;
    const xp = (kills * enemy.xp_reward + clears * boss.xp_reward)
      * (cb.xpMultiplier + (cb.ancientWisdomActive ? this.dungeonIndex * 0.02 : 0));
    const levelBefore = this.party.team[0].level;
    for (const c of this.party.team) {
      const compass = c.artifactSlots.find(s => s?.id === "phantom_compass");
      c.gainXp(xp * (compass ? 1 + ARTIFACT_DEFS.phantom_compass.effectValue * (compass.level + 1) : 1));
    }
    this.earnGold(clears * boss.gold_reward * this.bossGoldMult());
    this.lifetimeKills += kills;
    this.lifetimeBossKills += clears;

    const drops = Math.min(this.lootMax - this.lootPool.length, Math.floor(kills * this.dropChanceBreakdown().total));
    for (let i = 0; i < drops; i++) {
      this.lootPool.push(getItem(undefined, floor + this.dungeonIndex * 5, this.rng));
    }
    this._lootCache = null;
    this.partyVersion++;
    Object.assign(report, {
      gold: this.gold - goldBefore, kills, items: Math.max(0, drops), floor,
      levels: this.party.team[0].level - levelBefore,
    });
    this.runAutoSeller();
    this.runAutoEquip();
    this.runAutoUpgrade();
    this.checkAchievements();
    return report;
  }

  /** Awards idle gold for time spent offline, capped at OFFLINE_GOLD_CAP_SECONDS. Returns gold earned. */
  applyOfflineProgress(elapsedMs: number): number {
    if (elapsedMs <= 0 || this.idleGoldRate <= 0) return 0;
    const elapsedSec = Math.min(elapsedMs / 1000, OFFLINE_GOLD_CAP_SECONDS);
    const earned = this.idleGoldRate * elapsedSec;
    this.earnGold(earned);
    return earned;
  }

  /** Returns the gold cost for the next level of an upgrade (doubles each level). */
  upgradeCost(charName: string, upgradeType: UpgradeType): number {
    const level = this.upgrades[charName][upgradeType];
    return Math.floor(UPGRADE_BASES[upgradeType] * Math.pow(2, level));
  }

  /**
   * Returns the party member who benefits most from the given item.
   * The lead always has first claim; companions compete on net damage gain.
   */
  bestRecipient(item: GearItem): Character {
    const lead = this.party.team[0];
    const leadCurrent = this.slotToCompare(lead, item);
    const itemPower = gearPower(item.stats);
    // Lead has first claim: give item to them if they have an empty slot or it beats their gear
    if (!leadCurrent || itemPower > gearPower(leadCurrent.stats)) return lead;
    // Lead doesn't benefit — pick the companion with the most to gain
    return this.party.team.slice(1).reduce((best, c) => {
      const bestCurrent = this.slotToCompare(best, item);
      const cCurrent = this.slotToCompare(c, item);
      const bestGain = itemPower - (bestCurrent ? gearPower(bestCurrent.stats) : 0);
      const cGain = itemPower - (cCurrent ? gearPower(cCurrent.stats) : 0);
      if (cGain > bestGain) return c;
      if (cGain === bestGain && c.dps > best.dps) return c;
      return best;
    }, lead);
  }

  private spawnNextEnemy(): Enemy {
    if (this.rng() < ELITE_SPAWN_CHANCE) {
      const elite = generateEliteEnemy(this.dungeonLevel, this.dungeonIndex, this.rng);
      this.addLog(`⚡ An elite ${elite.name.replace("Elite ", "")} appears. Elites always drop loot.`);
      return elite;
    }
    return generateEnemy(this.dungeonLevel, this.dungeonIndex, this.rng);
  }

  /** Auto-skill: after a kill, fires the next ready skill in the cycle. */
  private autoCastSkill(): void {
    if (this.autoSkillEnabled && Object.keys(this.activeEffects).length === 0) {
      const owned = Object.keys(SKILL_DEFS).filter(id => this.guildLevel(id) > 0);
      const n = owned.length;
      for (let i = 0; i < n; i++) {
        const idx = (this.skillCycleIdx + i) % n;
        if (this.doActivateSkill(owned[idx])) {
          this.skillCycleIdx = (idx + 1) % n;
          break;
        }
      }
    }
  }

  /** The healing that follows any kill. */
  private healAfterKill(): void {
    for (const c of this.party.team) {
      c.health = Math.min(c.maxHealth, c.health + (c.maxHealth - c.health) * COMBAT_HEAL_FRACTION);
    }

    // Druid wild_growth: heals all living members 2% maxHP on each kill
    if (this.party.team.some(c => c.isAlive() && c.abilities.includes("wild_growth"))) {
      for (const c of this.party.team) {
        if (c.isAlive()) c.health = Math.min(c.maxHealth, c.health + c.maxHealth * 0.02);
      }
    }

    // Bloodstone: heal party on each kill, scales with level
    let bloodHealFrac = 0;
    for (const c of this.party.team) {
      const bloodSlot = c.artifactSlots.find(s => s?.id === "bloodstone");
      if (bloodSlot) bloodHealFrac += ARTIFACT_DEFS[bloodSlot.id].effectValue * (bloodSlot.level + 1);
    }
    if (bloodHealFrac > 0) {
      for (const ally of this.party.team) {
        ally.health = Math.min(ally.maxHealth, ally.health + ally.maxHealth * bloodHealFrac);
      }
    }
  }

  /** Handles enemy defeat: awards XP/gold/loot, applies pending party abilities, and advances the floor. */
  onEnemyDeath(): void {
    if (this.rush) { this.onRushBossDeath(); return; }
    this.bossEncounterTime = 0;
    for (const key of Object.keys(this.activeEffects)) {
      this.activeEffects[key] -= 1;
      if (this.activeEffects[key] <= 0) delete this.activeEffects[key];
    }
    for (const key of Object.keys(this.skillCooldowns)) {
      this.skillCooldowns[key] -= 1;
      if (this.skillCooldowns[key] <= 0) delete this.skillCooldowns[key];
    }
    this.autoCastSkill();
    const name = this.enemy.name;
    this.lifetimeEnemyKills[name] = (this.lifetimeEnemyKills[name] ?? 0) + 1;
    if (this.enemy.isElite) this.lifetimeEliteKills += 1;
    const xp = this.enemy.xp_reward;
    this.addLog(`${name} falls. +${xp} XP.`);
    const xpCb = this.constellationBonuses;
    const constellationXpMult = xpCb.xpMultiplier + (xpCb.ancientWisdomActive ? this.dungeonIndex * 0.02 : 0);
    const levelsBeforeXp = this.party.team.map(c => c.level);
    for (const c of this.party.team) {
      // Phantom Compass: per-character XP bonus, scales with level
      const compassSlot = c.artifactSlots.find(s => s?.id === "phantom_compass");
      const xpMult = compassSlot ? 1 + ARTIFACT_DEFS["phantom_compass"].effectValue * (compassSlot.level + 1) : 1;
      c.gainXp(xp * xpMult * constellationXpMult);
      while (c.pendingPartyAbilities.length > 0) {
        const ability = c.pendingPartyAbilities.shift()!;
        if (ability === "battle_standard") {
          for (const other of this.party.team) {
            if (other !== c) other.scaleOwnDps(1.1);
          }
          this.addLog(`${c.name} raises the Battle Standard: party DPS +10%.`);
        } else if (ability === "arcane_study") {
          for (const other of this.party.team) {
            other.xpMultiplier *= 1.25;
          }
          this.addLog(`${c.name} learns Arcane Study: party XP +25%.`);
        } else if (ability === "holy_light") {
          for (const other of this.party.team) {
            other.health = Math.min(other.maxHealth, other.health + 5);
          }
          this.addLog(`${c.name}'s Holy Light heals the party 5 HP.`);
        }
      }
    }

    this.killStreak += 1;
    if (this.killStreak > this.lifetimeBestKillStreak) this.lifetimeBestKillStreak = this.killStreak;
    if (this.party.team.some((c, i) => c.level > levelsBeforeXp[i])) this.partyVersion++;

    this.healAfterKill();

    this.runAutoSeller(); // sell existing loot before new drops land
    this.runAutoEquip();  // equip existing loot before new drops land
    if (this.enemy.isBoss) {
      const draught = (this.consumableCharges.gold_draught ?? 0) > 0;
      this.earnGold(this.enemy.gold_reward * this.bossGoldMult() * (draught ? GOLD_DRAUGHT_MULT : 1));
      if (draught) this.consumableCharges.gold_draught = this.consumableCharges.gold_draught! - 1;
      this.lifetimeBossKills += 1;
      if (this.lootPool.length < this.lootMax) {
        const drop = randomSetDrop(this.dungeonLevel + this.dungeonIndex * 5, this.rng);
        this.lootPool.push(drop);
        if (drop.quality === "divine") this.lifetimeDivine = 1;
        else if (QUAL.indexOf(drop.quality as typeof QUAL[number]) >= QUAL.indexOf("legendary")) this.lifetimeLegendary = 1;
        this.addLog(`Dropped: ${drop.getName()}.`);
      }
      if (this.guildLevel("rune_forge") >= 1 && this.rng() < BOSS_RUNE_CHANCE) {
        this.dropRandomLesserRune("Boss", BOSS_RUNE_CHANCE);
      }
      // Artifact drop: dungeon 3+ (dungeonIndex >= 2), 10% chance
      if (this.dungeonIndex >= 2 && this.rng() < BOSS_ARTIFACT_CHANCE) {
        const artifactId = ARTIFACT_DROP_POOL[Math.floor(this.rng() * ARTIFACT_DROP_POOL.length)];
        this.artifactInventory.push({ id: artifactId, level: 0, fuel: 0 });
        this.addLog(`✨ The boss dropped ${ARTIFACT_DEFS[artifactId].name} (a ${BOSS_ARTIFACT_CHANCE * 100}% chance).`);
      }
      if (this.hasSetEffect("cooldown_reset") && Object.keys(this.skillCooldowns).length > 0) {
        this.skillCooldowns = {};
        this.addLog("Warlord's Grasp: every skill is ready again.");
      }
      this.dungeonLevel += 1;
      this.floorKills = 0;
      if (this.dungeonLevel > this.highestLevel) {
        if (this.grudgeChance() > 0) this.addLog(`The grudge against floor ${this.highestLevel} is settled.`);
        this.highestLevel = this.dungeonLevel;
        this.syncSmartSeller();
      }
      const cpLevel = this.prestigeUpgrades["checkpoint"] ?? 0;
      const isCheckpoint = cpLevel > 0 && this.dungeonLevel % 5 === 0 && this.dungeonLevel <= cpLevel * 5;
      if (isCheckpoint) {
        this.checkpointLevel = this.dungeonLevel;
        this.addLog(`⚑ Checkpoint: if the party falls, it wakes on floor ${this.checkpointLevel}.`);
      }
      this.lastStandUsedThisFloor = false;
      this.addLog(`Floor ${this.dungeonLevel}. Enemies here have about 30% more HP than on the floor above.`);
      this.enemy = this.spawnNextEnemy();
    } else {
      const dropChance = this.dropChanceBreakdown().total;
      if ((this.enemy.isElite || this.rng() < dropChance) && this.lootPool.length < this.lootMax) {
        const effectiveLevel = this.dungeonLevel + this.dungeonIndex * 5;
        const drop = getItem(undefined, effectiveLevel + this.rollDeeperLevels(), this.rng);
        this.lootPool.push(drop);
        if (drop.quality === "divine") this.lifetimeDivine = 1;
        else if (QUAL.indexOf(drop.quality as typeof QUAL[number]) >= QUAL.indexOf("legendary")) this.lifetimeLegendary = 1;
        this.addLog(`Dropped: ${drop.getName()}.`);
      }
      if (this.enemy.isElite && this.guildLevel("rune_forge") >= 1 && this.rng() < this.eliteRuneChance()) {
        this.dropRandomLesserRune("Elite", this.eliteRuneChance());
      }
      if (this.enemy.isElite && this.rng() < ELITE_SET_PIECE_CHANCE && this.lootPool.length < this.lootMax) {
        const setDrop = randomSetDrop(this.dungeonLevel + this.dungeonIndex * 5, this.rng);
        this.lootPool.push(setDrop);
        this.addLog(`The elite also dropped a set piece: ${setDrop.getName()} (a ${ELITE_SET_PIECE_CHANCE * 100}% chance).`);
      }
      // Executioner's Mark: elite triggers (level+1) extra boss-quality set piece drop checks
      const execMarkSlot = this.party.team
        .flatMap(c => c.artifactSlots)
        .find(s => s?.id === "executioners_mark");
      if (this.enemy.isElite && execMarkSlot) {
        const checks = execMarkSlot.level + 1;
        for (let i = 0; i < checks && this.lootPool.length < this.lootMax; i++) {
          const execDrop = randomSetDrop(this.dungeonLevel + this.dungeonIndex * 5, this.rng);
          this.lootPool.push(execDrop);
          this.addLog(`⚔ Executioner's Mark: ${execDrop.getName()}.`);
        }
      }
      this.kills += 1;
      this.floorKills += 1;
      if (this.floorKills >= killsForFloor(this.dungeonLevel)) {
        this.floorKills = 0;
        this.addLog(`Floor ${this.dungeonLevel} cleared. The boss is next.`);
        const isGateBoss = this.dungeonLevel % 5 === 4;
        this.enemy = generateBoss(this.dungeonLevel, this.dungeonIndex, this.party.team.length, isGateBoss, this.rng);
      } else {
        this.enemy = this.spawnNextEnemy();
      }
    }
    // Kill-based Quartermaster items count down after the kill they applied to.
    for (const id of ["whetstone", "lucky_charm"] as const) {
      if ((this.consumableCharges[id] ?? 0) > 0) this.consumableCharges[id] = this.consumableCharges[id]! - 1;
    }
    this._lootCache = null;
    this._artifactInvCache = null;
    this.runAutoUpgrade();
    this.checkAchievements();
  }

  /** Handles party wipe: increments deaths, resets to checkpoint, and fully restores all HP. */
  onPlayerDeath(): void {
    // A rush costs the run nothing: no death, no lost floor, no broken streak.
    if (this.rush) { this.endRush("The party fell"); return; }
    this.deaths += 1;
    this.killStreak = 0;
    this.deathFloors[this.dungeonLevel] = (this.deathFloors[this.dungeonLevel] ?? 0) + 1;
    // Plain about what a wipe costs and keeps (§4: don't soften death; state the mechanic).
    const msg = `The party falls on floor ${this.dungeonLevel}. It wakes on floor ${this.checkpointLevel} — gear, gold and levels kept.`;
    this.addLog(msg);
    if (this.dungeonLevel === this.highestLevel) {
      this.addLog(`Grudge against floor ${this.highestLevel}: ${Math.round(this.grudgeChance() * 100)}% of drops roll ${GRUDGE_LEVELS} floors deeper until its boss falls.`);
    }
    this.dungeonLevel = this.checkpointLevel;
    this.lifetimeKills += this.kills; // the run's count restarts; the lifetime total must not
    this.kills = 0;
    this.bossEncounterTime = 0;
    this.floorKills = 0;
    for (const c of this.party.team) {
      c.health = c.maxHealth;
    }
    this.enemy = generateEnemy(this.checkpointLevel, this.dungeonIndex, this.rng);
  }

  /** Whether any hero wears all three pieces of the set with this effect. */
  private hasSetEffect(effect: string): boolean {
    const set = SET_DEFS.find(d => d.effect3pc === effect);
    return !!set && this.party.team.some(c => c.inventory.equippedItems().filter(i => i.setName === set.name).length >= 3);
  }

  /** Chance an elite drops a rune, with Plunderer's Kit counted. */
  private eliteRuneChance(): number {
    return ELITE_RUNE_CHANCE * (this.hasSetEffect("elite_rune") ? PLUNDERER_RUNE_MULT : 1);
  }

  /** Drops a random lesser-tier rune into the rune inventory and logs it with the given source label. */
  private dropRandomLesserRune(source: string, chance: number): void {
    const lesserIds = Object.keys(RUNE_DEFS).filter(id => id.endsWith("_lesser"));
    const runeId = lesserIds[Math.floor(this.rng() * lesserIds.length)];
    this.runeInventory.push(RUNE_DEFS[runeId]);
    this.addLog(`${source} dropped a ${RUNE_DEFS[runeId].name} (a ${Math.round(chance * 100)}% chance).`);
  }

  /** Passes a displaced item to the best recipient if it is an upgrade for them; otherwise sells it. */
  private disposeItem(old: GearItem): void {
    if (this.isUpgradeForAnyMember(old)) {
      const recipient = this.bestRecipient(old);
      const further = recipient.equipItem(old);
      recipient.recomputeSetBonuses();
      this.addLog(`${recipient.name} equips ${old.getName()}.`);
      if (further) {
        this.earnGold(further.sellValue);
        this.lifetimeSold += 1;
        this.addLog(`Sold ${further.getName()} for ${further.sellValue}g.`);
      }
    } else {
      this.earnGold(old.sellValue);
      this.lifetimeSold += 1;
      this.addLog(`Sold ${old.getName()} for ${old.sellValue}g.`);
    }
  }

  /**
   * Returns the equipped item that would be displaced if this item were equipped.
   * For rings, returns the weaker ring (the one that will be replaced).
   */
  /** Sentinel returned by slotToCompare when a slot is locked. Its enormous power prevents displacement. */
  private static readonly LOCKED: GearItem = new GearItem("main_hand", "sword", "divine", "valor", { dps: 1e12 }, 1);

  /** Returns the item that would be displaced if the new item were auto-equipped, respecting gear locks.
   *  Returns LOCKED sentinel (enormous power) when displacement is blocked by a lock. */
  private slotToCompare(c: Character, item: GearItem): GearItem | null {
    if (item.slot !== "ring1") {
      const existing = c.inventory.slots[item.slot];
      // Locked slot: block replacement if occupied; block filling if empty and locked
      if (c.lockedSlots.has(item.slot)) return GameState.LOCKED;
      return existing;
    }
    // Ring logic
    const r1 = c.inventory.slots.ring1;
    const r2 = c.inventory.slots.ring2;
    const r1Locked = c.lockedSlots.has("ring1");
    const r2Locked = c.lockedSlots.has("ring2");
    if (!r1 || !r2) {
      // At least one ring slot is empty — block filling if that empty slot is locked
      if (!r1 && r1Locked && !r2 && r2Locked) return GameState.LOCKED;
      if (!r1 && r1Locked) return r1 ?? null; // r1 locked and empty → try r2
      if (!r2 && r2Locked) return r2 ?? null; // r2 locked and empty → try r1
      return null; // fill empty slot
    }
    if (r1Locked && r2Locked) return GameState.LOCKED; // both occupied and locked
    if (r1Locked) return r2; // only r2 can be displaced
    if (r2Locked) return r1; // only r1 can be displaced
    return gearPower(r1.stats) <= gearPower(r2.stats) ? r1 : r2; // weaker ring displaced
  }

  /** Toggles the lock state of a gear slot on a character. Locked slots are skipped by auto systems. */
  toggleGearLock(charIdx: number, slot: string): string {
    const char = this.party.team[charIdx];
    if (!char) return this.respond();
    const s = slot as Slot;
    if (char.lockedSlots.has(s)) char.lockedSlots.delete(s);
    else char.lockedSlots.add(s);
    return this.respond();
  }

  /** Sells all loot items matching the auto-sell quality list, skipping items that are upgrades. */
  toggleAutoAction(type: "auto_equip" | "auto_sell" | "auto_upgrade"): string {
    if (type === "auto_equip") this.autoEquipEnabled = !this.autoEquipEnabled;
    else if (type === "auto_sell") this.autoSellEnabled = !this.autoSellEnabled;
    else if (type === "auto_upgrade") this.autoUpgradeEnabled = !this.autoUpgradeEnabled;
    return this.respond();
  }

  private runAutoSeller(): void {
    if (!(this.prestigeUpgrades["auto_seller"] > 0)) return;
    if (!this.autoSellEnabled) return;
    const smartFull = (this.prestigeUpgrades["smart_seller"] ?? 0) > 0 && this.lootPool.length >= this.lootMax;
    if (this.autoSellQualities.length === 0 && !smartFull) return;
    const toSell = this.lootPool.filter(item => {
      if (this.isUpgradeForAnyMember(item)) return false;
      if (this.autoSellQualities.includes(item.quality)) return true;
      return smartFull; // chest full + smart seller: clear non-upgrades regardless of quality
    });
    if (toSell.length === 0) return;
    const gold = toSell.reduce((sum, item) => sum + item.sellValue, 0);
    this.earnGold(gold);
    this.lifetimeSold += toSell.length;
    this.lootPool = this.lootPool.filter(item => !toSell.includes(item));
    this._lootCache = null;
    this.addLog(`Auto Seller: sold ${toSell.length} item${toSell.length === 1 ? "" : "s"} for ${gold}g.`);
  }

  /** Adds any newly available quality tiers to autoSellQualities when Smart Seller is owned. */
  private syncSmartSeller(): void {
    if (!(this.prestigeUpgrades["smart_seller"] > 0)) return;
    const threshold = autoSellThreshold(this.highestLevel);
    for (let i = 0; i <= threshold; i++) {
      const quality = QUAL[i];
      if (!this.autoSellQualities.includes(quality)) {
        this.autoSellQualities.push(quality);
      }
    }
  }

  /** Equips all upgrade items from the loot pool, cascading displaced items to other party members. */
  private runAutoEquip(): void {
    if (!(this.prestigeUpgrades["auto_equip"] > 0)) return;
    if (!this.autoEquipEnabled) return;
    let anyEquipped = false;
    let found = true;
    while (found) {
      found = false;
      for (let i = 0; i < this.lootPool.length; i++) {
        const item = this.lootPool[i];
        if (this.isUpgradeForAnyMember(item)) {
          this.lootPool.splice(i, 1);
          const target = this.bestRecipient(item);
          const old = target.equipItem(item);
          target.recomputeSetBonuses();
          this.addLog(`Auto Equip: ${target.name} equips ${item.getName()}.`);
          if (old) this.disposeItem(old);
          anyEquipped = true;
          found = true;
          break;
        }
      }
    }
    if (anyEquipped) {
      this._lootCache = null;
      this.partyVersion++;
    }
  }

  /** Greedily buys the cheapest affordable stat upgrade for any party member until gold runs out. */
  /** Returns the cost of the next available guild hall upgrade, or 0 if all are owned. */
  private nextGuildHallCost(): number {
    let cheapest = Infinity;
    for (const [type, costs] of Object.entries(GUILD_HALL_COSTS)) {
      const owned = this.guildLevel(type);
      if (owned < costs.length && this.dungeonIndex >= (GUILD_HALL_DUNGEON_REQ[type] ?? 0)) {
        cheapest = Math.min(cheapest, costs[owned]);
      }
    }
    return cheapest === Infinity ? 0 : cheapest;
  }

  private runAutoUpgrade(): void {
    if (!(this.prestigeUpgrades["auto_upgrade"] > 0)) return;
    if (!this.autoUpgradeEnabled) return;
    const upgradeTypes: UpgradeType[] = ["dps", "xp", "click", "hp", "defense"];
    let bought = true;
    while (bought) {
      bought = false;
      let cheapest: { char: Character; type: UpgradeType; cost: number } | null = null;
      for (const c of this.party.team) {
        for (const type of upgradeTypes) {
          const cost = this.upgradeCost(c.name, type);
          if (this.gold >= cost && (!cheapest || cost < cheapest.cost)) {
            cheapest = { char: c, type, cost };
          }
        }
      }
      if (cheapest) {
        const { char, type } = cheapest;
        this.gold -= cheapest.cost;
        this.upgrades[char.name][type] += 1;
        this._upgradesCache = null;
        applyUpgradeStatEffect(char, type);
        this.addLog(`Auto Upgrade: ${char.name} ${type} → Lv${this.upgrades[char.name][type]}`);
        bought = true;
      }
    }
  }

  /** Returns true if the given item is a net damage upgrade for at least one party member. */
  private isUpgradeForAnyMember(item: GearItem): boolean {
    return this.party.team.some(c => {
      const equipped = this.slotToCompare(c, item);
      return !equipped || gearPower(item.stats) > gearPower(equipped.stats);
    });
  }

  /** Appends a message to the combat log, evicting the oldest entry when full. */
  private addLog(message: string): void {
    this.log.push(message);
    if (this.log.length > MAX_LOG) this.log.shift();
  }

  /** Reconstructs a GameState from a serialized snapshot. */
  static fromDict(d: GameStateDict): GameState {
    const gs = new GameState();
    gs.party.team = [];
    gs.upgrades = {};

    gs.dungeonLevel = d.dungeon_level;
    gs.gold = d.gold;
    gs.kills = d.kills;
    gs.deaths = d.deaths ?? 0;
    gs.highestLevel = d.highest_level ?? d.dungeon_level;
    gs.log = [...d.log];

    for (const cd of d.party) {
      const c = Character.fromDict(cd);
      // Older saves could hold a companion with the hero's name, sharing one set of upgrades.
      if (gs.party.team.some(other => other.name === c.name)) c.name += " II";
      gs.party.addPlayer(c);
      gs.upgrades[c.name] = {
        dps: d.upgrades[cd.name]?.dps?.level ?? 0,
        xp: d.upgrades[cd.name]?.xp?.level ?? 0,
        click: d.upgrades[cd.name]?.click?.level ?? 0,
        hp: d.upgrades[cd.name]?.hp?.level ?? 0,
        defense: d.upgrades[cd.name]?.defense?.level ?? 0,
      };
    }

    gs.lootPool = d.loot_pool.map((item) => GearItem.fromDict(item));

    gs.prestigePoints = d.prestige_points ?? 0;
    // Saves hold the lifetime totals with this run included; the fields hold them without it.
    gs.lifetimeKills = Math.max(0, (d.lifetime_kills ?? 0) - gs.kills);
    gs.lifetimeDeaths = Math.max(0, (d.lifetime_deaths ?? 0) - gs.deaths);
    gs.lifetimeBestLevel = d.lifetime_best_level ?? d.highest_level ?? 1;
    gs.lifetimeEnemyKills = { ...(d.lifetime_enemy_kills ?? {}) };
    gs.totalPrestiges = d.total_prestiges ?? 0;
    gs.prestigeUpgrades = { ...(d.prestige_upgrades ?? {}) };
    gs.prestigePartyClasses = { ...(d.prestige_party_classes ?? {}) };
    gs.autoSellQualities = [...(d.auto_sell_qualities ?? [])];
    gs.autoEquipEnabled = d.auto_equip_enabled ?? true;
    gs.autoSellEnabled = d.auto_sell_enabled ?? true;
    gs.autoUpgradeEnabled = d.auto_upgrade_enabled ?? true;
    gs.checkpointLevel = d.checkpoint_level ?? 1;
    gs.floorKills = d.floor_kills ?? 0;
    gs.dungeonIndex = d.dungeon_index ?? 0;
    gs.idleGoldRate = d.idle_gold_rate ?? 0;
    gs.guildUpgrades = { ...(d.guild_upgrades ?? {}) };
    gs.deathFloors = { ...(d.death_floors ?? {}) };
    // Migrate old timestamp-based cooldowns (values > 1000) to 0 (kill-based system)
    const rawCooldowns = d.skill_cooldowns ?? {};
    gs.skillCooldowns = Object.fromEntries(
      Object.entries(rawCooldowns).map(([k, v]) => [k, v > 1000 ? 0 : v])
    );
    gs.activeEffects = { ...(d.active_effects ?? {}) };
    gs.runId = d.run_id ?? newId();
    gs.savedAt = d.saved_at ?? 0;
    gs.achievementsUnlocked = new Set(d.achievements_unlocked ?? []);
    gs.earnedTitle = d.earned_title || "nobody";
    gs.lifetimeGold = d.lifetime_gold ?? 0;
    gs.lifetimeLoot = d.lifetime_loot ?? 0;
    gs.lifetimeSold = d.lifetime_sold ?? 0;
    gs.lifetimeBossKills = d.lifetime_boss_kills ?? 0;
    gs.lifetimeLegendary = d.lifetime_legendary ?? 0;
    gs.lifetimeDivine = d.lifetime_divine ?? 0;
    gs.lifetimeDivineSold = d.lifetime_divine_sold ?? 0;
    gs.lifetimeEliteKills = d.lifetime_elite_kills ?? 0;
    gs.lifetimeRunesSold = d.lifetime_runes_sold ?? 0;
    gs.lifetimeRunesCombined = d.lifetime_runes_combined ?? 0;
    gs.lifetimeSkillActivations = d.lifetime_skill_activations ?? 0;
    gs.lifetimeUpgradesBought = d.lifetime_upgrades_bought ?? 0;
    gs.runeInventory = [...(d.rune_inventory ?? [])];
    gs.gearStash = (d.gear_stash ?? []).map(item => GearItem.fromDict(item));
    // Legacy saves may store artifact IDs as plain strings; current format is ArtifactInstance
    const rawArtifacts = (d.artifact_inventory ?? []) as (string | ArtifactInstance)[];
    gs.artifactInventory = rawArtifacts.map(item => {
      if (typeof item === "string") {
        return LEGACY_UPGRADED_MAP[item]
          ? { ...LEGACY_UPGRADED_MAP[item], fuel: 0 }
          : { id: item as ArtifactEffectId, level: 0, fuel: 0 };
      }
      return LEGACY_UPGRADED_MAP[item.id] && item.level === 0
        ? { ...LEGACY_UPGRADED_MAP[item.id], fuel: item.fuel ?? 0 }
        : { id: item.id as ArtifactEffectId, level: item.level ?? 0, fuel: item.fuel ?? 0 };
    });
    gs.killStreak = d.kill_streak ?? 0;
    gs.lifetimeBestKillStreak = d.lifetime_best_kill_streak ?? 0;
    gs.consumableCharges = { ...(d.consumable_charges ?? {}) };
    gs.lifetimeClicks = d.lifetime_clicks ?? 0;
    gs.earnedAvatars = new Set(d.earned_avatars ?? ["default"]);
    gs.earnedBorders = new Set(d.earned_borders ?? ["none"]);
    gs.selectedAvatar = d.selected_avatar ?? "default";
    gs.selectedBorder = d.selected_border ?? "none";
    gs.autoPrestigeEnabled = d.auto_prestige_enabled ?? false;
    gs.autoPrestigeThreshold = d.auto_prestige_threshold ?? 5;
    gs.autoSkillEnabled = d.auto_skill_enabled ?? false;
    gs.bossEncounterTime = d.boss_enrage_time ?? 0;
    gs.retiredHeroes = [...(d.retired_heroes ?? [])];
    gs.retirementCount = d.retirement_count ?? 0;
    gs.unlockedHeroClasses = new Set(d.unlocked_hero_classes ?? ["fighter", "rogue", "mage"]);
    gs.legacyTitles = new Set(d.legacy_titles ?? []);
    gs.needsHeroCreation = d.needs_hero_creation ?? false;
    gs.constellationShards = d.constellation_shards ?? 0;
    if (d.constellation_node_levels) {
      gs.constellationNodeLevels = new Map(Object.entries(d.constellation_node_levels as Record<string, number>));
    } else if (d.constellation_nodes) {
      gs.constellationNodeLevels = new Map((d.constellation_nodes as string[]).map(id => [id, 1]));
    }

    // Backfill cosmetic rewards for saves predating the avatar/border reward system
    for (const def of ACHIEVEMENTS) {
      if (def.tiers) {
        for (const tier of def.tiers) {
          if (gs.achievementsUnlocked.has(`${def.id}_${tier.label}`) && tier.reward) {
            if (tier.reward.type === "avatar" && tier.reward.cosmetic) gs.earnedAvatars.add(tier.reward.cosmetic);
            if (tier.reward.type === "border" && tier.reward.cosmetic) gs.earnedBorders.add(tier.reward.cosmetic);
          }
        }
      } else {
        if (gs.achievementsUnlocked.has(def.id) && def.reward) {
          if (def.reward.type === "avatar" && def.reward.cosmetic) gs.earnedAvatars.add(def.reward.cosmetic);
          if (def.reward.type === "border" && def.reward.cosmetic) gs.earnedBorders.add(def.reward.cosmetic);
        }
      }
    }

    // Migrate old checkpoint_1/2/3 one-time upgrades to single leveled checkpoint
    if (!("checkpoint" in gs.prestigeUpgrades)) {
      const cp3 = (gs.prestigeUpgrades["checkpoint_3"] ?? 0) > 0;
      const cp2 = (gs.prestigeUpgrades["checkpoint_2"] ?? 0) > 0;
      const cp1 = (gs.prestigeUpgrades["checkpoint_1"] ?? 0) > 0;
      gs.prestigeUpgrades["checkpoint"] = cp3 ? 10 : cp2 ? 6 : cp1 ? 3 : 0;
      delete gs.prestigeUpgrades["checkpoint_1"];
      delete gs.prestigeUpgrades["checkpoint_2"];
      delete gs.prestigeUpgrades["checkpoint_3"];
    }

    gs.enemy = {
      name: d.enemy.name,
      level: d.enemy.level,
      hp: d.enemy.hp,
      max_hp: d.enemy.max_hp,
      xp_reward: d.enemy.xp_reward,
      gold_reward: d.enemy.gold_reward,
      attack_dps: d.enemy.attack_dps,
      isBoss: d.enemy.is_boss ?? false,
      isElite: d.enemy.is_elite ?? false,
    };

    gs.rushPaid = count(d.rush_paid, 100_000);
    gs.rushRenown = count(d.rush_renown);
    gs.rushBest = {
      bosses: count(d.rush_best?.bosses, 100_000),
      floor: count(d.rush_best?.floor, 200_000),
      dungeon: count(d.rush_best?.dungeon),
    };
    const saved = readRush(d.rush, gs.enemy);
    if (saved) {
      gs.rush = saved.rush;
      gs.enemy = saved.boss;
    }

    return gs;
  }
}

/** Names of GameState methods that perform an action and return serialized JSON.
 *  main.ts's call() dispatcher only accepts these, with argument types checked. */
export type GameAction = {
  [K in keyof GameState]: GameState[K] extends (...args: never[]) => string ? K : never
}[keyof GameState];

// ─── Total max stacks across all guild upgrades (used for Patron gold tier) ───
const GUILD_MAX_STACKS = Object.values(GUILD_HALL_COSTS).reduce((s, costs) => s + costs.length, 0);

/** All achievement definitions. Defined after GameState so getValue functions can reference it. */
export const ACHIEVEMENTS: AchievementDef[] = [
  // ── Combat ────────────────────────────────────────────────────────────────
  {
    id: "first_kill", name: "Drawing Blood",
    description: "Score your first kill.",
    category: "combat", hidden: false,
    getValue: gs => gs.lifetimeKills + gs.kills,
  },
  {
    id: "kills_tiered", name: "Slayer",
    description: "Kill enemies across your journey.",
    category: "combat", hidden: false,
    tiers: [
      { label: "bronze", threshold: 100,   reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 1_000, reward: { type: "avatar", cosmetic: "dragon" } },
      { label: "gold",   threshold: 10_000, reward: { type: "title", title: "Slayer" } },
    ],
    getValue: gs => gs.lifetimeKills + gs.kills,
  },
  {
    id: "boss_kills_tiered", name: "Boss Hunter",
    description: "Slay mighty bosses.",
    category: "combat", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10,  reward: { type: "border", cosmetic: "iron" } },
      { label: "silver", threshold: 50,  reward: { type: "border", cosmetic: "silver" } },
      { label: "gold",   threshold: 100, reward: { type: "border", cosmetic: "blood" } },
    ],
    getValue: gs => gs.lifetimeBossKills,
  },
  {
    id: "kill_all_types", name: "Bestiary",
    description: "Kill every type of enemy.",
    category: "combat", hidden: false,
    reward: { type: "avatar", cosmetic: "wolf" },
    getValue: gs => new Set(Object.keys(gs.lifetimeEnemyKills).map(n => n.split(" ").pop()!)).size >= ENEMY_NOUNS.length ? 1 : 0,
  },
  {
    id: "deathless_depth", name: "Untouchable",
    description: "???",
    category: "combat", hidden: true,
    reward: { type: "border", cosmetic: "void" },
    getValue: gs => gs.deaths === 0 && gs.highestLevel >= 20 ? 1 : 0,
  },
  {
    id: "die_50", name: "Veteran of Many Deaths",
    description: "???",
    category: "combat", hidden: true,
    reward: { type: "title", title: "The Undying" },
    getValue: gs => gs.lifetimeDeaths + gs.deaths >= 50 ? 1 : 0,
  },
  // ── Explorer ──────────────────────────────────────────────────────────────
  {
    id: "depth_tiered", name: "Spelunker",
    description: "Descend ever deeper into the dungeon.",
    category: "explorer", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10, reward: { type: "gold", value: 250 } },
      { label: "silver", threshold: 25, reward: { type: "border", cosmetic: "frost" } },
      { label: "gold",   threshold: 50, reward: { type: "border", cosmetic: "twilight" } },
    ],
    getValue: gs => gs.lifetimeBestLevel,
  },
  {
    id: "depth_100", name: "Into the Abyss",
    description: "Reach depth 100.",
    category: "explorer", hidden: false,
    reward: { type: "title", title: "Abyssal" },
    getValue: gs => gs.lifetimeBestLevel >= 100 ? 1 : 0,
  },
  {
    id: "dungeons_tiered", name: "Dungeon Crawler",
    description: "Venture into multiple dungeons.",
    category: "explorer", hidden: false,
    tiers: [
      { label: "bronze", threshold: 5,  reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 10, reward: { type: "avatar", cosmetic: "hunter" } },
      { label: "gold",   threshold: 25, reward: { type: "border", cosmetic: "ancient" } },
    ],
    getValue: gs => gs.dungeonIndex,
  },
  // ── Collector ─────────────────────────────────────────────────────────────
  {
    id: "first_loot", name: "Treasure Hunter",
    description: "Loot your first item.",
    category: "collector", hidden: false,
    getValue: gs => gs.lifetimeLoot,
  },
  {
    id: "first_legendary", name: "Legendary",
    description: "???",
    category: "collector", hidden: true,
    reward: { type: "avatar", cosmetic: "gem" },
    getValue: gs => gs.lifetimeLegendary,
  },
  {
    id: "first_divine", name: "Touched by the Gods",
    description: "???",
    category: "collector", hidden: true,
    reward: { type: "border", cosmetic: "gold" },
    getValue: gs => gs.lifetimeDivine,
  },
  {
    id: "full_kit", name: "Fully Loaded",
    description: "Have every party member fully equipped.",
    category: "collector", hidden: false,
    reward: { type: "avatar", cosmetic: "warlord" },
    getValue: gs => gs.party.team.every(c => SLOTS.every(slot => c.inventory.slots[slot] !== null)) ? 1 : 0,
  },
  {
    id: "items_looted_tiered", name: "Hoarder",
    description: "Accumulate items from the dungeon.",
    category: "collector", hidden: false,
    tiers: [
      { label: "bronze", threshold: 50,  reward: { type: "gold", value: 250 } },
      { label: "silver", threshold: 200, reward: { type: "gold", value: 500 } },
      { label: "gold",   threshold: 500, reward: { type: "avatar", cosmetic: "explorer" } },
    ],
    getValue: gs => gs.lifetimeLoot,
  },
  {
    id: "items_sold_tiered", name: "Merchant",
    description: "Sell items to the vendor.",
    category: "collector", hidden: false,
    tiers: [
      { label: "bronze", threshold: 25,  reward: { type: "gold", value: 250 } },
      { label: "silver", threshold: 100, reward: { type: "gold", value: 500 } },
      { label: "gold",   threshold: 500, reward: { type: "title", title: "The Gilded" } },
    ],
    getValue: gs => gs.lifetimeSold,
  },
  // ── Wealth ────────────────────────────────────────────────────────────────
  {
    id: "gold_tiered", name: "Gold Rush",
    description: "Earn gold across your adventure.",
    category: "wealth", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10_000,    reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 100_000,   reward: { type: "avatar", cosmetic: "merchant" } },
      { label: "gold",   threshold: 1_000_000, reward: { type: "border", cosmetic: "platinum" } },
    ],
    getValue: gs => gs.lifetimeGold,
  },
  {
    id: "sell_divine", name: "Letting Go",
    description: "???",
    category: "wealth", hidden: true,
    reward: { type: "avatar", cosmetic: "coin" },
    getValue: gs => gs.lifetimeDivineSold,
  },
  // ── Prestige ──────────────────────────────────────────────────────────────
  {
    id: "first_prestige", name: "Reborn",
    description: "Return to Town for the first time.",
    category: "prestige", hidden: false,
    reward: { type: "border", cosmetic: "arcane" },
    getValue: gs => gs.totalPrestiges,
  },
  {
    id: "prestiges_tiered", name: "Phoenix",
    description: "Rise from the ashes again and again.",
    category: "prestige", hidden: false,
    tiers: [
      { label: "bronze", threshold: 5,  reward: { type: "border", cosmetic: "mystic" } },
      { label: "silver", threshold: 10, reward: { type: "border", cosmetic: "celestial" } },
      { label: "gold",   threshold: 25, reward: { type: "title", title: "The Eternal" } },
    ],
    getValue: gs => gs.totalPrestiges,
  },
  {
    id: "prestige_shop_full", name: "The Complete Package",
    description: "Purchase every item in the Hall of Renown.",
    category: "prestige", hidden: false,
    reward: { type: "border", cosmetic: "obsidian" },
    getValue: gs => Object.keys(PRESTIGE_SHOP_COSTS).every(k => (gs.prestigeUpgrades[k] ?? 0) > 0) ? 1 : 0,
  },
  // ── Guild ─────────────────────────────────────────────────────────────────
  {
    id: "guild_unlocked", name: "Founding Member",
    description: "Unlock the Guild Hall.",
    category: "guild", hidden: false,
    getValue: gs => (gs.prestigeUpgrades["guild_hall_access"] ?? 0) > 0 || Object.values(gs.guildUpgrades).some(v => v > 0) ? 1 : 0,
  },
  {
    id: "guild_max", name: "Guild Master",
    description: "Max every Guild Hall upgrade.",
    category: "guild", hidden: false,
    reward: { type: "title", title: "Guild Master" },
    getValue: gs => Object.keys(GUILD_HALL_COSTS).every(k => gs.guildLevel(k) >= GUILD_HALL_COSTS[k].length) ? 1 : 0,
  },
  {
    id: "guild_upgrades_tiered", name: "Patron",
    description: "Invest in the Guild Hall.",
    category: "guild", hidden: false,
    tiers: [
      { label: "bronze", threshold: 3,                reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 6,                reward: { type: "avatar", cosmetic: "medal" } },
      { label: "gold",   threshold: GUILD_MAX_STACKS, reward: { type: "border", cosmetic: "sovereign" } },
    ],
    getValue: gs => Object.values(gs.guildUpgrades).reduce((s: number, v) => s + (v as number), 0),
  },
  // ── Party ─────────────────────────────────────────────────────────────────
  {
    id: "not_alone", name: "Not Alone",
    description: "Hire your first companion.",
    category: "guild", hidden: false,
    getValue: gs => gs.party.team.length >= 2 ? 1 : 0,
  },
  {
    id: "band_of_heroes", name: "Band of Heroes",
    description: "Field a full 5-member party.",
    category: "guild", hidden: false,
    reward: { type: "avatar", cosmetic: "crown" },
    getValue: gs => gs.party.team.length >= 5 ? 1 : 0,
  },
  {
    id: "battle_ready", name: "Battle Ready",
    description: "Activate a skill for the first time.",
    category: "guild", hidden: false,
    getValue: gs => gs.lifetimeSkillActivations,
  },
  {
    id: "arsenal", name: "Arsenal",
    description: "Unlock all active skills.",
    category: "guild", hidden: false,
    reward: { type: "avatar", cosmetic: "wizard" },
    getValue: gs => Object.keys(SKILL_DEFS).filter(id => gs.guildLevel(id) > 0).length >= Object.keys(SKILL_DEFS).length ? 1 : 0,
  },
  // ── Runes ─────────────────────────────────────────────────────────────────
  {
    id: "arcane_brand", name: "Arcane Brand",
    description: "Socket your first rune.",
    category: "runes", hidden: false,
    getValue: gs => gs.party.team.some(c => Object.keys(c.runes ?? {}).length > 0) ? 1 : 0,
  },
  {
    id: "forge_master", name: "Forge Master",
    description: "Combine runes for the first time.",
    category: "runes", hidden: false,
    getValue: gs => gs.lifetimeRunesCombined,
  },
  {
    id: "fully_attuned", name: "Fully Attuned",
    description: "Fill every rune slot on one character.",
    category: "runes", hidden: false,
    reward: { type: "avatar", cosmetic: "rune" },
    getValue: gs => gs.party.team.some(c => Object.keys(c.runes ?? {}).length >= 9) ? 1 : 0,
  },
  {
    id: "ancient_power", name: "Ancient Power",
    description: "???",
    category: "runes", hidden: true,
    reward: { type: "border", cosmetic: "runic" },
    getValue: gs =>
      gs.runeInventory.some(r => r.tier === "ancient") ||
      gs.party.team.some(c => Object.values(c.runes ?? {}).some(r => r?.tier === "ancient")) ? 1 : 0,
  },
  {
    id: "gem_collector", name: "Gem Collector",
    description: "Amass a collection of runes.",
    category: "runes", hidden: false,
    tiers: [
      { label: "bronze", threshold: 5,  reward: { type: "gold", value: 250 } },
      { label: "silver", threshold: 15, reward: { type: "gold", value: 500 } },
      { label: "gold",   threshold: 30, reward: { type: "avatar", cosmetic: "crystal" } },
    ],
    getValue: gs => gs.runeInventory.length,
  },
  {
    id: "rune_trader", name: "Rune Trader",
    description: "Sell runes to earn gold.",
    category: "runes", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10,  reward: { type: "gold", value: 250 } },
      { label: "silver", threshold: 50,  reward: { type: "gold", value: 500 } },
      { label: "gold",   threshold: 200, reward: { type: "avatar", cosmetic: "scales" } },
    ],
    getValue: gs => gs.lifetimeRunesSold,
  },
  // ── Combat (additions) ────────────────────────────────────────────────────
  {
    id: "elite_hunter", name: "Elite Hunter",
    description: "Slay elite enemies.",
    category: "combat", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10,  reward: { type: "gold", value: 250 } },
      { label: "silver", threshold: 50,  reward: { type: "border", cosmetic: "crimson" } },
      { label: "gold",   threshold: 200, reward: { type: "avatar", cosmetic: "flame" } },
    ],
    getValue: gs => gs.lifetimeEliteKills,
  },
  // ── Wealth (additions) ────────────────────────────────────────────────────
  {
    id: "upgrade_junkie", name: "Upgrade Junkie",
    description: "Buy stat upgrades for your party.",
    category: "wealth", hidden: false,
    tiers: [
      { label: "bronze", threshold: 50,    reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 250,   reward: { type: "border", cosmetic: "shadow" } },
      { label: "gold",   threshold: 1_000, reward: { type: "border", cosmetic: "emerald" } },
    ],
    getValue: gs => gs.lifetimeUpgradesBought,
  },
  // ── Clicks ────────────────────────────────────────────────────────────────
  {
    id: "clicks_tiered", name: "Clicking Maniac",
    description: "Click to deal bonus damage.",
    category: "combat", hidden: false,
    tiers: [
      { label: "bronze", threshold: 100,    reward: { type: "border", cosmetic: "bronze" } },
      { label: "silver", threshold: 1_000,  reward: { type: "avatar", cosmetic: "hawk" } },
      { label: "gold",   threshold: 10_000, reward: { type: "border", cosmetic: "storm" } },
    ],
    getValue: gs => gs.lifetimeClicks,
  },
  // ── Constellations ────────────────────────────────────────────────────────
  {
    id: "first_light", name: "First Light",
    description: "Unlock your first Constellation node.",
    category: "guild", hidden: false,
    reward: { type: "gold", value: 500 },
    getValue: gs => gs.constellationNodeLevels.size,
  },
  {
    id: "stargazer_tiered", name: "Stargazer",
    description: "Illuminate the Constellation tree.",
    category: "guild", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10, reward: { type: "gold", value: 1_000 } },
      { label: "silver", threshold: 30, reward: { type: "avatar", cosmetic: "star" } },
      { label: "gold",   threshold: 70, reward: { type: "title", title: "The Starborn" } },
    ],
    getValue: gs => gs.constellationNodeLevels.size,
  },
  {
    id: "constellation_master", name: "Constellation Master",
    description: "Unlock every node in the Constellation tree.",
    category: "guild", hidden: false,
    reward: { type: "title", title: "Celestial" },
    getValue: gs => gs.constellationNodeLevels.size >= Object.keys(CONSTELLATION_NODE_DEFS).length ? 1 : 0,
  },
  // ── Artifacts ────────────────────────────────────────────────────────────
  {
    id: "relic_finder", name: "Relic Finder",
    description: "Equip an artifact to a hero for the first time.",
    category: "collector", hidden: false,
    reward: { type: "gold", value: 250 },
    getValue: gs => gs.party.team.some(c => c.artifactSlots.some(s => s !== null)) ? 1 : 0,
  },
  {
    id: "archaeologist_tiered", name: "Archaeologist",
    description: "Collect a variety of distinct artifacts.",
    category: "collector", hidden: false,
    tiers: [
      { label: "bronze", threshold: 3,                       reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 6,                       reward: { type: "avatar", cosmetic: "compass" } },
      { label: "gold",   threshold: ARTIFACT_DROP_POOL.length, reward: { type: "title", title: "The Collector" } },
    ],
    getValue: gs => new Set([
      ...gs.artifactInventory.map(a => a.id),
      ...gs.party.team.flatMap(c => c.artifactSlots.filter((s): s is ArtifactInstance => s !== null).map(s => s.id)),
    ]).size,
  },
  {
    id: "artifact_max_level", name: "Ancient Relic",
    description: "???",
    category: "collector", hidden: true,
    reward: { type: "border", cosmetic: "relic" },
    getValue: gs => [
      ...gs.artifactInventory,
      ...gs.party.team.flatMap(c => c.artifactSlots.filter((s): s is ArtifactInstance => s !== null)),
    ].some(a => a.level >= 5) ? 1 : 0,
  },
  // ── Kill Streak ───────────────────────────────────────────────────────────
  {
    id: "on_a_roll_tiered", name: "On a Roll",
    description: "Build an unstoppable kill streak.",
    category: "combat", hidden: false,
    tiers: [
      { label: "bronze", threshold: 25,  reward: { type: "avatar", cosmetic: "skull" } },
      { label: "silver", threshold: 100, reward: { type: "border", cosmetic: "ember" } },
      { label: "gold",   threshold: 500, reward: { type: "title", title: "The Relentless" } },
    ],
    getValue: gs => gs.lifetimeBestKillStreak,
  },
  // ── Party ─────────────────────────────────────────────────────────────────
  {
    id: "full_roster", name: "Full Roster",
    description: "Field a full 6-member party.",
    category: "guild", hidden: false,
    reward: { type: "title", title: "The Warlord" },
    getValue: gs => gs.party.team.length >= 6 ? 1 : 0,
  },
  // ── Skills ───────────────────────────────────────────────────────────────
  {
    id: "tactician_tiered", name: "Tactician",
    description: "Master the art of skill activation.",
    category: "guild", hidden: false,
    tiers: [
      { label: "bronze", threshold: 10,    reward: { type: "gold", value: 500 } },
      { label: "silver", threshold: 100,   reward: { type: "border", cosmetic: "spellfire" } },
      { label: "gold",   threshold: 1_000, reward: { type: "title", title: "Spellblade" } },
    ],
    getValue: gs => gs.lifetimeSkillActivations,
  },
];
