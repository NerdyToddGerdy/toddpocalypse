/**
 * Pure HTML/string builders shared by the main.ts renderer.
 * Nothing in this module may touch the DOM (`document`/`window`) — these functions
 * take serialized state and return markup strings, which keeps them unit-testable.
 */
import {
  type AchievementReward,
  type Factor,
  type HeroDps,
  type LootOdds,
  type SummaryLine,
  type ConsumableView,
  OFFLINE_GOLD_CAP_SECONDS,
  BOSS_RUNE_CHANCE,
  PRESTIGE_UNLOCK_LEVEL,
  RUSH_AWAY_LIMIT_MS,
  RUSH_BOSSES_PER_RENOWN,
  RUSH_RENOWN_SHARE,
  FLOORS_PER_RENOWN,
  RUSH_START_BELOW,
  RUSH_UNLOCK_DUNGEON_INDEX,
  type AchievementTierLabel,
  AVATAR_DEFS,
  BORDER_DEFS,
  CLICK_UPGRADE_EFFECT,
  DEFENSE_UPGRADE_EFFECT,
  AWAY_FIGHT_RATE,
  DPS_UPGRADE_EFFECT,
  type AwayReport,
  formatNumber,
  formatGold,
  type GameStateDict,
  HP_UPGRADE_EFFECT,
  SKILL_DEFS,
  SKILL_STACK_COOLDOWN_CUT,
  SKILL_STACK_POWER,
  skillExtraHeroes,
  startingGoldForLevel,
  UPGRADE_EFFECTS,
  GRUDGE_LEVELS,
} from "../engine.js";
import {
  autoSellThreshold,
  buildSetBonusHTML,
  type GearItemDict,
  type GearStats,
  QUAL,
  QUALITY_CLASSES,
  qualityClass,
  type EnchantOdds,
} from "../gear.js";
import { CLASS_ABILITIES, type Rune } from "../character.js";
import { ENEMY_NOUNS } from "../dungeon.js";
import type { SlotInfo } from "../cloud.js";

/** Serialized character snapshot as rendered by the UI. */
export type CharDict = GameStateDict["party"][number];
/** CharDict augmented with the renderer-computed effective_dps (base dps × upgrade multiplier). */
export type CharDictWithEffectiveDps = CharDict & { effective_dps?: number };
/** Data for one ability card in the skills tooltip. */
export interface AbilityCardData { icon: string; name: string; desc: string; level: number; unlocked: boolean; }

const EMOJI_SPR: Record<string, string> = {
  "⚔": "sword",  "⚔️": "sword",
  "🛡": "shield",
  "💀": "skull",
  "💎": "gem",
  "🏆": "trophy",
  "💰": "bag",
  "🪙": "coin",
  "🍀": "clover",
  "🔥": "flame",
  "📖": "book",
  "📦": "chest",
  "🏰": "castle",
  "⚑": "flag",
  "🚩": "redflag",
  "👑": "crown",
  "👁": "eye",
  "👢": "boot",
  "🧥": "robe",
  "🌑": "moon",
  "✨": "sparkle",
  "⚠": "warning",
  "🏹": "bow",
  "🗡": "dagger",
  "🔮": "orb",
  "⚡": "lightning",
  "🌿": "herb",
  "🩸": "blood",
  "📜": "scroll",
  "🧤": "armor",
  "❤": "heart",  "♥": "heart",
  "💍": "ring",
  "⛑": "helmet",
};

/**
   * Returns an inline 16×16 pixel sprite span for a mapped emoji, or the raw emoji as fallback.
   *
   * @param emoji - the name of the emoji
   * @returns The inline 16x16 pixel sprite span for a mapped emoji, or the raw emoji as fallback
*/
export function getSprite(emoji: string): string {
  const name = EMOJI_SPR[emoji];
  return name ? `<span class="spr spr-${name}" aria-hidden="true"></span>` : emoji;
}

/** Colors for each enrage stack level (index 0 = charging/not enraged, 1+ = stack N). */
export const ENRAGE_COLORS = ["#f59e0b", "#ef4444", "#dc2626", "#b91c1c", "#991b1b", "#7f1d1d"];

/** Bar fill gradient per enrage stack (current in-progress fill). */
export const ENRAGE_BAR_GRADIENTS = [
  "linear-gradient(90deg, #b45309, #f59e0b)",
  "linear-gradient(90deg, #ef4444, #f87171)",
  "linear-gradient(90deg, #dc2626, #ef4444)",
  "linear-gradient(90deg, #b91c1c, #dc2626)",
  "linear-gradient(90deg, #991b1b, #b91c1c)",
  "linear-gradient(90deg, #7f1d1d, #991b1b)",
];

export function enrageColor(stack: number): string {
  return ENRAGE_COLORS[Math.min(stack, ENRAGE_COLORS.length - 1)];
}

export function enrageBarGradient(stack: number): string {
  return ENRAGE_BAR_GRADIENTS[Math.min(stack, ENRAGE_BAR_GRADIENTS.length - 1)];
}

/**
 * get the labels for the upgrade section.
 * @param utype - The upgrade type identifier (for example, "dps" or "xp").
 * @param level - the numeric upgrade level
 * @returns a string of the calculated effect's percentage.
 */
export function getUpgradeBonusLabel(utype: string, level: number): string {
  if (level === 0) return "";
  switch (utype) {
    case "dps":     return `+${(level * DPS_UPGRADE_EFFECT * 100).toFixed(0)}% DPS`;
    case "xp":      return `+${Math.round(level * UPGRADE_EFFECTS.xp * 100)}% XP`;
    case "click":   return `+${(level * CLICK_UPGRADE_EFFECT * 100).toFixed(0)}% Click`;
    case "hp":      return `+${(level * HP_UPGRADE_EFFECT * 100).toFixed(0)}% HP`;
    case "defense": return `+${(level * DEFENSE_UPGRADE_EFFECT * 100).toFixed(0)}% Def`;
    default:        return "";
  }
}

/**
 * Like {@link getUpgradeBonusLabel} but strips the trailing stat name — used in the mobile grid where the name is already on the left.
 *
 * @param utype - string - The upgrade type identifier (for example, "dps" or "xp")
 * @param level - number - the numeric upgrade level
 * @returns - string - string without the stat name for the mobile version
 */
export function getMobileUpgradeValue(utype: string, level: number): string {
  const full = getUpgradeBonusLabel(utype, level);
  return full ? full.replace(/\s+\S+$/, "") : "";
}

// RecordImages for the hero character and their companions
export const HERO_IMG: Record<string, string> = {
  fighter: "hero_fighter.png",
  rogue:   "hero_rogue.png",
  mage:    "hero_mage.png",
  paladin: "hero_paladin.png",
  ranger:  "hero_ranger.png",
  druid:   "hero_fighter.png",
};

export const RUNE_STAT_LABELS: Record<string, string> = {
  dps: "DPS", maxHp: "Max HP", haste: "Haste", goldBonus: "Gold Bonus", xpMultiplier: "XP Mult", critChance: "Crit Chance",
};
export const RUNE_ICONS: Record<string, string> = {
  striking: "⚔️", warding: "🛡", swiftness: "💨", greed: "💰", fortune: "🍀", wrath: "💢",
};
export const ALL_SLOTS = ["main_hand","off_hand","helmet","chest","gloves","legs","shoes","ring1","ring2"] as const;
export const SLOT_LABELS: Record<string, string> = {
  main_hand: "Main Hand", off_hand: "Off Hand", helmet: "Helmet", chest: "Chest",
  gloves: "Gloves", legs: "Legs", shoes: "Shoes", ring1: "Ring 1", ring2: "Ring 2",
};

export const SKILL_NAMES: Record<string, string> = {
  skill_battle_cry:    "📯 Battle Cry",
  skill_shadow_strike: "🌑 Shadow Strike",
  skill_arcane_surge:  "⚡ Arcane Surge",
  skill_consecrate:    "🙏 Consecrate",
  skill_volley:        "🏹 Volley",
  skill_entangle:      "🌿 Entangle",
};
export const SKILL_DESCS: Record<string, string> = {
  skill_battle_cry:    "Doubles party damage for 8 kills.",
  skill_shadow_strike: "Triples all damage (tick + click) for 5 kills.",
  skill_arcane_surge:  "Triples party damage for 6 kills.",
  skill_consecrate:    "Instantly heals all party members for 50% of their max HP.",
  skill_volley:        "×2.5 party DPS for 6 kills.",
  skill_entangle:      "Reduces enemy attack by 60% for 8 kills.",
};

export function renderAutoSellerConfig(state: GameStateDict): string {
  const threshold = autoSellThreshold(state.highest_level);
  const checked = new Set(state.auto_sell_qualities ?? []);
  const rows = (QUAL as readonly string[]).slice(0, threshold + 1).map(q =>
    `<label class="auto-sell-row">
      <input type="checkbox" data-action="toggle-auto-sell" data-quality="${q}" ${checked.has(q) ? "checked" : ""} />
      <span class="auto-sell-name ${qualityClass(q)}">${q}</span>
    </label>`
  ).join("");
  const nextIdx = threshold + 1;
  const nextFloor = nextIdx * 4 + 1;
  const nextTier = nextIdx < (QUAL as readonly string[]).length - 1
    ? `<div class="auto-sell-next">Next: <span class="${qualityClass((QUAL as readonly string[])[nextIdx])}">${(QUAL as readonly string[])[nextIdx]}</span> at floor ${nextFloor}</div>`
    : "";
  return `<div class="auto-seller-config">${rows}${nextTier}</div>`;
}

/** Returns a short "Current: …" label for a stackable prestige upgrade, or "" if not applicable. */
export function prestigeCurrentStat(type: string, owned: number): string {
  if (owned <= 0) return "";
  switch (type) {
    case "starting_gold":  return `Current: +${startingGoldForLevel(owned)}g per run`;
    case "xp_bonus":       return `Current: +${owned * 10}% XP`;
    case "gold_bonus":     return `Current: +${owned * 10}% gold`;
    case "dps_bonus":      return `Current: +${owned * 5}% DPS`;
    case "gold_mastery":   return `Current: +${owned * 20}% boss gold`;
    case "gear_luck":      return `Current: +${Math.min(owned * 5, 75)}% drop chance`;
    case "checkpoint":     return `Current: respawn at floor ${owned * 5}`;
    case "stash":          return `Current: ${[3, 6, 10, 15][owned - 1] ?? 15} stash slots`;
    default: return "";
  }
}

/** Returns a short "Current: …" label for a guild upgrade at its current tier, or "" if not applicable. */
export function guildCurrentStat(type: string, stacks: number, lootMax: number): string {
  if (stacks <= 0) return "";
  switch (type) {
    case "expanded_armory": return `Current: ${lootMax} loot slots`;
    case "companion_hall":  return stacks >= 3 ? "Current: Party Slots IV + V + VI unlocked" : stacks >= 2 ? "Current: Party Slots IV + V unlocked" : "Current: Party Slot IV unlocked";
    case "rune_forge":      return `Current: Forge Tier ${stacks}`;
    default: return "";
  }
}

/** Renders Guild Hall upgrade cards with current stack count, gold cost, and description. */
export function guildUpgradePreview(type: string, stacks: number, lootMax: number): string {
  if (type === "expanded_armory") {
    const cur = lootMax;
    return `Loot chest: ${cur} → ${cur + 2} slots`;
  }
  if (type === "companion_hall") {
    return stacks === 0 ? "Unlocks: Party Slot IV" : stacks === 1 ? "Unlocks: Party Slot V" : "Unlocks: Party Slot VI";
  }
  return "";
}

export function runeStatSummary(c: CharDict): string {
  const totals: Record<string, number> = {};
  for (const rune of Object.values(c.runes ?? {})) {
    if (!rune) continue;
    totals[rune.statKey] = (totals[rune.statKey] ?? 0) + rune.value;
  }
  const chips = Object.entries(totals)
    .map(([key, val]) => `<span class="pdoll-stat-chip">+${val} ${RUNE_STAT_LABELS[key] ?? key}</span>`)
    .join("");
  return chips || `<span class="pdoll-stats-empty">No runes socketed</span>`;
}

export function charMiniHeader(c: CharDict): string {
  const heroImg = HERO_IMG[c.character_class] ?? HERO_IMG.fighter;
  const hpPct = c.max_health > 0 ? Math.max(0, Math.round((c.health / c.max_health) * 100)) : 0;
  const xpPct = c.xp_to_next > 0 ? Math.round((c.xp / c.xp_to_next) * 100) : 0;
  const hpLow = hpPct <= 25;
  return `<div class="char-mini-header">
    <img class="char-mini-sprite" src="${heroImg}" alt="${c.character_class}">
    <div class="char-mini-info">
      <div class="char-mini-name">${c.name}</div>
      <div class="char-mini-class">${c.character_class} · <span class="char-level">Lv ${c.level}</span></div>
      <div class="char-mini-dps">${c.dps.toFixed(1)} DPS</div>
      <div class="char-mini-bars">
        <div class="char-mini-bar-wrap">
          <div class="char-mini-bar hp-fill${hpLow ? " hp-bar-low" : ""}" style="width:${hpPct}%"></div>
        </div>
        <div class="char-mini-bar-wrap">
          <div class="char-mini-bar xp-fill" style="width:${xpPct}%"></div>
        </div>
      </div>
    </div>
  </div>`;
}

export function buildRuneTooltipHTML(rune: Rune & { slotLabel: string }): string {
  const icon = RUNE_ICONS[rune.type] ?? "🔮";
  const statLabel = RUNE_STAT_LABELS[rune.statKey] ?? rune.statKey;
  const TIER_LABELS: Record<string, string> = { lesser: "Lesser", greater: "Greater", flawless: "Flawless", ancient: "Ancient" };
  const TIER_CLS: Record<string, string> = { lesser: "tt-rarity quality-common", greater: "tt-rarity quality-legendary", flawless: "tt-rarity quality-epic", ancient: "tt-rarity quality-divine" };
  const tierLabel = TIER_LABELS[rune.tier] ?? rune.tier;
  const tierCls = TIER_CLS[rune.tier] ?? "tt-rarity quality-common";
  return `
    <span class="tt-name">${getSprite(icon)} ${rune.name}</span>
    <div class="${tierCls}">${tierLabel}</div>
    <div class="tt-subtitle">${rune.slotLabel}</div>
    <div class="tt-divider"></div>
    <div class="tt-stats"><div class="tt-stat-row"><span class="tt-stat-label">${statLabel}</span><span class="tt-stat-val tt-dps">+${rune.value}</span></div></div>
  `;
}

/** Builds the inner HTML for the item tooltip given a serialized GearItemDict. */
export function buildTooltipHTML(item: GearItemDict, equippedSetCount = 0): string {
  const qc = qualityClass(item.quality);
  const stats = item.stats ?? { dps: item.damage };
  const defs: [keyof GearStats, string, string, boolean][] = [
    ["dps",        "Damage",      "tt-dps",   true],
    ["maxHp",      "Max HP",      "tt-hp",    true],
    ["clickBonus", "Click Dmg",   "tt-click", true],
    ["defense",    "Defense",     "tt-def",   false],
    ["critChance", "Crit Chance", "tt-crit",  false],
    ["goldBonus",  "Gold Find",   "tt-gold",  false],
    ["lifesteal",  "Lifesteal",   "tt-life",  false],
    ["haste",      "Haste",       "tt-haste", false],
    ["xpBonus",    "XP Bonus",    "tt-xp",    false],
  ];
  const statRows = defs
    .filter(([k]) => (stats[k] ?? 0) > 0)
    .map(([k, label, cls, isNumeric]) => {
      const v = stats[k]!;
      const fmt = isNumeric ? `+${v.toFixed(1)}` : `+${(v * 100).toFixed(0)}%`;
      return `<div class="tt-stat-row"><span class="tt-stat-label">${label}</span><span class="tt-stat-val ${cls}">${fmt}</span></div>`;
    })
    .join("");
  const rarity = item.quality.charAt(0).toUpperCase() + item.quality.slice(1);
  const setBlock = item.set_name ? buildSetBonusHTML(item.set_name, equippedSetCount) : "";
  return `
    <span class="tt-name ${qc}">${item.short_name ?? item.name}</span>
    <div class="tt-rarity ${qc}">${rarity}</div>
    <div class="tt-subtitle">${item.slot_display} · Floor ${item.dungeon_level}</div>
    <div class="tt-divider"></div>
    <div class="tt-stats">${statRows || '<div class="tt-stat-row"><span class="tt-stat-label">No stats</span></div>'}</div>
    ${item.enchant ? `<div class="tt-stat-row tt-enchant"><span class="tt-stat-label">✦ Enchant, included above</span><span class="tt-stat-val">${formatStats({ [item.enchant.stat]: item.enchant.value })}</span></div>` : ""}
    ${setBlock}
    <div class="tt-divider"></div>
    <div class="tt-sell">Sell: ${formatGold(item.sell_value)}</div>
  `;
}

export function statRow(label: string, value: string, cls = ""): string {
  return `<div class="tt-stat-row"><span class="tt-stat-label">${label}</span><span class="tt-stat-val${cls ? " " + cls : ""}">${value}</span></div>`;
}

export function buildCharTooltipHTML(c: CharDictWithEffectiveDps): string {
  const classAbilities = CLASS_ABILITIES[c.character_class] ?? [];
  const unlocked = classAbilities.filter(a => c.abilities.includes(a.id));
  const rows = [
    statRow("DPS",        `${(c.effective_dps ?? c.dps).toFixed(1)}`,                   "tt-dps"),
    statRow("HP",         `${Math.ceil(c.health)} / ${c.max_health}`, "tt-hp"),
    c.click_bonus   > 0 ? statRow("Click Dmg",   `+${c.click_bonus.toFixed(1)}`,           "tt-click") : "",
    c.damage_reduction > 0 ? statRow("Defense",  `+${(c.damage_reduction * 100).toFixed(0)}%`, "tt-def")   : "",
    c.crit_chance   > 0 ? statRow("Crit Chance", `+${(c.crit_chance * 100).toFixed(1)}%`,  "tt-crit")  : "",
    c.gold_bonus    > 0 ? statRow("Gold Find",   `+${(c.gold_bonus * 100).toFixed(0)}%`,   "tt-gold")  : "",
    c.lifesteal     > 0 ? statRow("Lifesteal",   `+${(c.lifesteal * 100).toFixed(0)}%`,    "tt-life")  : "",
    c.haste         > 0 ? statRow("Haste",        `+${(c.haste * 100).toFixed(0)}%`,        "tt-haste") : "",
    c.xp_multiplier > 1 ? statRow("XP Bonus",    `${(c.xp_multiplier * 100).toFixed(0)}%`, "tt-xp")   : "",
  ].filter(Boolean).join("");
  const runeSquares = ALL_SLOTS.map(slot => {
    const rune: Rune | undefined = c.runes?.[slot];
    if (!rune) return `<span class="tt-rune-slot empty" title="${SLOT_LABELS[slot] ?? slot}: empty"></span>`;
    const tierClass = rune.tier ?? "lesser";
    const icon = RUNE_ICONS[rune.type] ?? "🔮";
    const statLabel = RUNE_STAT_LABELS[rune.statKey] ?? rune.statKey;
    return `<span class="tt-rune-slot ${tierClass}" title="${SLOT_LABELS[slot] ?? slot}: ${icon} +${rune.value} ${statLabel}"></span>`;
  }).join("");
  const runeBadges = `<div class="tt-divider"></div><div class="tt-rune-row">${runeSquares}</div>`;
  const abilityBadges = unlocked.length
    ? `<div class="tt-divider"></div><div class="tt-abilities">${unlocked.map(a => `<span class="tt-ability">${getSprite(a.icon)} ${a.name}</span>`).join("")}</div>`
    : "";
  const heroImg = HERO_IMG[c.character_class] ?? HERO_IMG.fighter;
  return `
    <img class="tt-hero-portrait" src="${heroImg}" alt="${c.character_class}">
    <span class="tt-name">${c.name}</span>
    <div class="tt-rarity" style="color:var(--parchment-dim);text-transform:none;font-weight:400">Lv${c.level} ${c.character_class}</div>
    <div class="tt-divider"></div>
    <div class="tt-stats">${rows}</div>
    ${runeBadges}
    ${abilityBadges}
  `;
}

export function buildPartyTooltipHTML(party: CharDictWithEffectiveDps[]): string {
  const alive = party.filter(c => c.health > 0);
  const totalDps  = alive.reduce((s, c) => s + (c.effective_dps ?? c.dps), 0);
  const totalHp   = party.reduce((s, c) => s + Math.ceil(c.health), 0);
  const totalMaxHp = party.reduce((s, c) => s + c.max_health, 0);
  const members = party.map(c =>
    `<div class="tt-stat-row"><span class="tt-stat-label">${c.name}</span><span class="tt-stat-val" style="color:var(--parchment-dim);font-weight:400">Lv${c.level} ${c.character_class}</span></div>`
  ).join("");
  return `
    <span class="tt-name">Your Party</span>
    <div class="tt-subtitle">${party.length} member${party.length !== 1 ? "s" : ""}</div>
    <div class="tt-divider"></div>
    <div class="tt-stats">
      ${statRow("Total DPS", totalDps.toFixed(1), "tt-dps")}
      ${statRow("Total HP",  `${totalHp} / ${totalMaxHp}`, "tt-hp")}
    </div>
    <div class="tt-divider"></div>
    <div class="tt-stats">${members}</div>
  `;
}

function statParts(stats: GearStats): string[] {
  const parts: string[] = [];
  if (stats.dps)        parts.push(`+${stats.dps.toFixed(1)} DPS`);
  if (stats.maxHp)      parts.push(`+${stats.maxHp} HP`);
  if (stats.clickBonus) parts.push(`+${stats.clickBonus.toFixed(1)} Click`);
  if (stats.defense)    parts.push(`+${(stats.defense * 100).toFixed(0)}% Def`);
  if (stats.critChance) parts.push(`+${(stats.critChance * 100).toFixed(0)}% Crit`);
  if (stats.goldBonus)  parts.push(`+${(stats.goldBonus * 100).toFixed(0)}% Gold`);
  if (stats.lifesteal)  parts.push(`+${(stats.lifesteal * 100).toFixed(0)}% Life`);
  if (stats.haste)      parts.push(`+${(stats.haste * 100).toFixed(0)}% Haste`);
  if (stats.xpBonus)    parts.push(`+${(stats.xpBonus * 100).toFixed(0)}% XP`);
  return parts;
}

export function formatStats(stats: GearStats): string {
  return statParts(stats).join("  ") || "+0";
}

/** Renders loot chest stats as individual <span> elements for grid layout, with tri indicator on first stat. */
export function formatLootStats(tri: string, stats: GearStats): string {
  const parts = statParts(stats);
  if (parts.length === 0) return '<span class="loot-stat">+0</span>';
  return parts.map((p, i) => `<span class="loot-stat">${i === 0 && tri ? tri : ""}${p}</span>`).join("");
}

export function buildSkillTooltipHTML(a: AbilityCardData): string {
  const statusClass = a.unlocked ? "rarity-rare" : "rarity-common";
  const statusText  = a.unlocked ? "Unlocked" : `Requires Level ${a.level}`;
  return `
    <div class="tt-name">${getSprite(a.icon)} ${a.name}</div>
    <div class="tt-rarity ${statusClass}">${statusText}</div>
    <div class="tt-divider"></div>
    <div class="tt-stat-row"><span class="tt-stat-label">${a.desc}</span></div>`;
}

export function buildActiveSkillTooltipHTML(skillId: string, skillState?: { remaining: number; expiry: number; totalCooldown: number; isActive: boolean; onCooldown: boolean; heroes?: number }): string {
  const name = SKILL_NAMES[skillId] ?? skillId;
  const desc = SKILL_DESCS[skillId] ?? "";
  let cooldownKills: number;
  cooldownKills = skillState?.totalCooldown ?? SKILL_DEFS[skillId]?.cooldownKills ?? 30;
  let statusLine: string;
  if (skillState?.isActive) {
    const left = skillState.expiry;
    statusLine = `<div class="skill-tooltip-status skill-status-active">${getSprite("⚡")} Active — ${left} kill${left !== 1 ? "s" : ""} remaining</div>`;
  } else if (skillState?.onCooldown) {
    const left = skillState.remaining;
    statusLine = `<div class="skill-tooltip-status skill-status-cooldown">⏳ Cooldown — ${left} / ${cooldownKills} kills</div>`;
  } else {
    statusLine = `<div class="skill-tooltip-status skill-status-ready">✓ Ready</div>`;
  }
  const extra = skillExtraHeroes(skillState?.heroes ?? 1);
  const stackLine = extra > 0
    ? `<div class="skill-tooltip-stack">${skillState!.heroes} ${SKILL_DEFS[skillId]?.class}s: ${Math.round(extra * SKILL_STACK_COOLDOWN_CUT * 100)}% shorter cooldown, ${Math.round(extra * SKILL_STACK_POWER * 100)}% stronger</div>`
    : "";
  return `<div class="skill-tooltip"><div class="skill-tooltip-name">${name}</div><div class="skill-tooltip-desc">${desc}</div><div class="skill-tooltip-cd">Cooldown: ${cooldownKills} kills</div>${stackLine}${statusLine}</div>`;
}

/** Escapes text for HTML. */
function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** A multiplier as the player reads it: ×1.2, ×2, ×1.12. */
function times(v: number): string {
  return `×${Number(v.toFixed(2))}`;
}

/** The crit line on a hero sheet: "12% crit for ×2". */
export function critLabel(crit?: { chance: number; multiplier: number }): string {
  if (!crit) return "";
  return `${Number((crit.chance * 100).toFixed(1))}% crit for ×${crit.multiplier}`;
}

/** A probability as the player reads it: "45%", "12.3%", and "1 in 250" below 1%. */
export function formatOdds(p: number): string {
  if (p <= 0) return "—";
  if (p >= 0.01) return `${Number((p * 100).toFixed(1))}%`;
  return `1 in ${Math.round(1 / p).toLocaleString("en-US")}`;
}

/**
 * The DPS tooltip (#74): every part and multiplier in the order combat applies
 * them, so the numbers shown multiply out to the total shown.
 */
export function buildDpsTooltipHTML(d: {
  hero: HeroDps;
  party: { factors: Factor[]; runesmith: number; average: number; heroCount: number };
}): string {
  const { hero, party } = d;
  const base = hero.parts.reduce((a, p) => a + p.value, 0);
  const critAvg = 1 + Math.min(1, Math.max(0, hero.crit.chance)) * (hero.crit.multiplier - 1);
  const critPct = `${Number((hero.crit.chance * 100).toFixed(1))}% chance`;
  const rows: string[] = [
    ...hero.parts.map((p) => statRow(esc(p.label), p.value.toFixed(1), "tt-dps")),
    statRow("Base", base.toFixed(1)),
    ...hero.factors.map((f) => statRow(esc(f.label), times(f.value), "tt-dps")),
    statRow(`Crits: ${critPct}, ×${hero.crit.multiplier} damage`, `${times(critAvg)} avg`, "tt-crit"),
    ...hero.crit.sources.map((s) => statRow(`&nbsp;&nbsp;${esc(s.label)}`, `${Number((s.value * 100).toFixed(1))}%`)),
  ];
  const heroLine = hero.inactive
    ? `<div class="tt-note">${esc(hero.inactive)}</div>`
    : statRow(`${esc(hero.name)}, on average`, hero.average.toFixed(1), "tt-dps");
  const partyRows = [
    ...(party.runesmith > 0 ? [statRow("Runesmith", `+${party.runesmith.toFixed(1)}`, "tt-dps")] : []),
    ...party.factors.map((f) => statRow(esc(f.label), times(f.value), "tt-dps")),
  ];
  return `
    <div class="tt-name">${esc(hero.name)}'s damage</div>
    <div class="tt-divider"></div>
    <div class="tt-stats">${rows.join("")}</div>
    <div class="tt-divider"></div>
    ${heroLine}
    ${partyRows.length ? `<div class="tt-divider"></div><div class="tt-sub">Whole party</div><div class="tt-stats">${partyRows.join("")}</div>` : ""}
    <div class="tt-divider"></div>
    ${statRow(party.heroCount > 1 ? "Party total, on average" : "Total, on average", party.average.toFixed(1), "tt-dps")}
  `;
}

export function buildArtifactTooltipHTML(a: { id: string; level: number; name: string; icon: string; stat: string }): string {
  const lvlLabel = a.level > 0 ? ` +${a.level}` : "";
  return `
    <span class="tt-name">${getSprite(a.icon)} ${a.name}${lvlLabel}</span>
    <div class="tt-divider"></div>
    <div class="tt-stats"><div class="tt-stat-row"><span class="tt-stat-label">${a.stat || "No effect"}</span></div></div>
  `;
}

/** A reward in plain words: "+500 gold", "Title “Slayer”", "🐉 Dragon Slayer avatar". */
export function featRewardText(r: AchievementReward): string {
  if (r.type === "gold") return `+${formatNumber(r.value ?? 0)} gold`;
  if (r.type === "title") return `Title “${r.title}”`;
  if (r.type === "avatar") {
    const a = AVATAR_DEFS.find(x => x.id === r.cosmetic);
    return `${a ? `${a.icon} ${a.name}` : r.cosmetic} avatar`;
  }
  if (r.type === "border") {
    const b = BORDER_DEFS.find(x => x.id === r.cosmetic);
    return `${b?.name ?? r.cosmetic} border`;
  }
  return "";
}

/** One feat tier as the renderer sees it. */
export interface FeatTierView {
  label: AchievementTierLabel;
  threshold: number;
  reward?: AchievementReward;
  done: boolean;
}

/**
 * A feat's tiers as an ordered list — medal, goal and reward on one row, so the
 * card reads without a tooltip. The first unearned tier is marked as next.
 */
export function featTierList(tiers: FeatTierView[]): string {
  const next = tiers.find(t => !t.done);
  const rows = tiers.map(t => {
    const state = t.done ? " is-done" : t === next ? " is-next" : "";
    const reward = t.reward ? featRewardText(t.reward) : "";
    return `<li class="feat-tier feat-tier--${t.label}${state}">
      <span class="feat-tier-medal">${t.label[0].toUpperCase() + t.label.slice(1)}</span>
      <span class="feat-tier-goal">${formatNumber(t.threshold)}</span>
      <span class="feat-tier-reward">${reward}</span>
    </li>`;
  }).join("");
  return `<ol class="feat-tier-list">${rows}</ol>`;
}

/** Heroes per row of the mobile upgrade grid: as many as you have, at most three. */
export function upgradeGridColumns(partySize: number): number {
  return Math.max(1, Math.min(3, partySize));
}

/** One cell of the mobile upgrade grid: the price, with the current level and bonus beneath. */
export function mobileUpgradeButton(o: { charName: string; utype: string; label: string; level: number; cost: number; bonus: string }): string {
  const meta = `Lv ${o.level}${o.bonus ? ` ${o.bonus}` : ""}`;
  return `<button class="upgrade-btn ug-btn"
      data-action="upgrade"
      data-char="${o.charName}"
      data-type="${o.utype}"
      data-cost="${o.cost}"
      title="${o.label} — ${o.charName} (Lv ${o.level})">${formatGold(o.cost)}<span class="ug-btn-meta">${meta}</span></button>`;
}

/** Browser tab title: progress first, so it can be read from another tab. */
export function tabTitle(gold: number, floor: number): string {
  return `${formatNumber(gold)} gold · Floor ${floor} — GerdQuest: Idle Depths`;
}

/** The loot odds dialog (#74): the drop chance and each quality's odds on this floor. */
export function buildLootOddsHTML(odds: LootOdds, floor: number): string {
  const { drop } = odds;
  const dropRows = drop.parts.map((p, i) =>
    statRow(esc(p.label), `${i === 0 ? "" : "+"}${formatOdds(p.value)}`)).join("");
  const notes = [
    drop.capped ? `Capped at ${formatOdds(drop.cap)}.` : "",
    "Elites always drop loot, and 15% of the time a set piece as well. Bosses always drop a set piece.",
  ].filter(Boolean).map((n) => `<p class="odds-note">${n}</p>`).join("");
  const qualityNotes = [
    odds.effective_level !== floor
      ? `Rolled as floor ${odds.effective_level}: each dungeon past the first adds 5 floors.`
      : "",
    odds.quality_boost_chance > 0
      ? `${formatOdds(odds.quality_boost_chance)} of drops roll 8 floors deeper (constellations).`
      : "",
    odds.grudge_chance > 0
      ? `${formatOdds(odds.grudge_chance)} of drops roll ${GRUDGE_LEVELS} floors deeper: the party's grudge against floor ${odds.grudge_floor}, until its boss falls.`
      : "",
  ].filter(Boolean).map((n) => `<p class="odds-note">${n}</p>`).join("");
  const qualityRows = [...QUAL].reverse()
    .filter((q) => (odds.quality[q] ?? 0) > 0)
    .map((q) => {
      const p = odds.quality[q];
      return `<div class="drop-chart-row">
        <span class="drop-chart-label ${QUALITY_CLASSES[q]}">${q}</span>
        <div class="drop-chart-bar-wrap"><div class="drop-chart-bar" style="width:${(p * 100).toFixed(2)}%;background:var(--q-${q})"></div></div>
        <span class="drop-chart-pct">${formatOdds(p)}</span>
      </div>`;
    }).join("");
  return `
    <section class="odds-section">
      <h3 class="odds-head">An enemy drops loot <strong>${formatOdds(drop.total)}</strong> of the time</h3>
      <div class="tt-stats">${dropRows}</div>
      ${notes}
    </section>
    <section class="odds-section">
      <h3 class="odds-head">Quality of each drop</h3>
      ${qualityNotes}
      ${qualityRows}
    </section>`;
}

/** The welcome-back log line: what time away earned, and that nobody fought (#74). */
export function welcomeBackLine(report: AwayReport, elapsedMs: number): string {
  const mins = Math.round(elapsedMs / 60_000);
  if (mins < 1) return "";
  const away = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const brought = [
    ...(report.kills > 0 ? [plural(report.kills, "kill")] : []),
    ...(report.gold >= 1 ? [`${Math.floor(report.gold).toLocaleString("en-US")} gold`] : []),
    ...(report.levels > 0 ? [plural(report.levels, "level")] : []),
    ...(report.items > 0 ? [plural(report.items, "item")] : []),
  ];
  if (!brought.length) {
    return `Welcome back. You were away ${away}. A party with no gear can't fight without you, so nothing changed.`;
  }
  const fought = report.kills > 0 ? ` Your party held floor ${report.floor} at ${AWAY_FIGHT_RATE * 100}% speed.` : "";
  const capped = elapsedMs / 1000 > OFFLINE_GOLD_CAP_SECONDS
    ? ` Earnings stop after ${OFFLINE_GOLD_CAP_SECONDS / 3600}h.`
    : "";
  return `Welcome back. You were away ${away}.${fought} It brought back ${brought.join(", ")}.${capped}`;
}

type HeroSheet = GameStateDict["party"][number];
const hasGear = (c: HeroSheet) => Object.values(c.equipment).some(Boolean);

/** What a hero deals each second before crits and party bonuses: nothing until they wear a piece of gear. */
export function heroDps(c: HeroSheet, dpsUpgrades: number): number {
  return hasGear(c) ? c.dps * (1 + DPS_UPGRADE_EFFECT * dpsUpgrades) : 0;
}

/** A new game, untouched: the first enemy waits for the player to strike. */
export function awaitingFirstStrike(s: GameStateDict): boolean {
  return s.lifetime_kills === 0 && s.lifetime_deaths === 0 && s.enemy.hp === s.enemy.max_hp && !s.party.some(hasGear);
}

/** The next thing to do while nobody can fight alone, or "" once someone can. */
export function firstStepsHint(s: GameStateDict): string {
  if (!s.party.length || s.party.some(hasGear)) return "";
  const name = s.party[0].name;
  return s.loot_pool.length
    ? `Equip your loot. With one piece of gear, ${name} fights without you.`
    : `Tap Attack. ${name} has no gear yet, so every blow is yours.`;
}

/**
 * The Return to Town dialog body (#58): what you keep and what starts over, in
 * plain words, then the flavour line — flavour, not a rule (bible §5.6).
 */
export function buildReturnToTownHTML(s: { renown: number; keep: SummaryLine[]; reset: SummaryLine[]; nextRenownFloor?: number; best?: number }): string {
  const list = (items: SummaryLine[]) => `<ul>${items.map((i) => `<li>${esc(i.label)}</li>`).join("")}</ul>`;
  return `
    <p class="rtt-lead">You'll earn <strong>${s.renown} renown</strong>.</p>
    ${s.nextRenownFloor && s.best !== undefined ? `<p class="rtt-next">${renownNextLine(s.renown, s.nextRenownFloor, s.best)}</p>` : ""}
    <div class="rtt-lists">
      <section class="rtt-keep"><h3>You keep</h3>${list(s.keep)}</section>
      <section class="rtt-reset"><h3>Starts over</h3>${list(s.reset)}</section>
    </div>
    <p class="rtt-flavour">The dungeon shifts while you rest — its passages rearrange, and the depths forget you.</p>`;
}

/** What a player sees when claiming this device for cloud saves fails unexpectedly (#48). */
export function deviceClaimError(e: unknown): string {
  const detail = e instanceof Error ? e.message : String(e);
  return `✗ Couldn't make this the active device (${detail}). Your progress is saved here; try again in a moment.`;
}

/**
 * The enchant section of the gear slot dialog (#15): the item's enchant, the
 * table it rolls on with each stat's chance and value, and the price.
 */
export function enchantSectionHTML(item: GearItemDict, odds: EnchantOdds[], price: number, gold: number, charIdx: number, slot: string): string {
  const current = item.enchant
    ? `<p class="enchant-current">Enchanted: <strong>${formatStats({ [item.enchant.stat]: item.enchant.value })}</strong></p>`
    : `<p class="enchant-current">Not enchanted.</p>`;
  const rows = [...odds].sort((a, b) => b.chance - a.chance).map((o) =>
    `<li class="enchant-odds-row"><span>${formatStats({ [o.stat]: o.value })}</span><span class="enchant-odds-chance">${Math.round(o.chance * 100)}%</span></li>`).join("");
  const verb = item.enchant ? "Re-roll" : "Enchant";
  return `<section class="gear-sm-enchant">
      <h4 class="gear-sm-enchant-head">Enchant</h4>
      ${current}
      <p class="enchant-note">Rolls one of these${item.enchant ? " and replaces the current enchant" : ""}. Each enchant on this item costs more than the last.</p>
      <ul class="enchant-odds">${rows}</ul>
      <button class="guild-buy-btn gear-sm-enchant-btn" data-action="gear-slot-enchant" data-char-idx="${charIdx}" data-slot="${slot}" ${gold < price ? "disabled" : ""}>${verb} · ${formatGold(price)}</button>
    </section>`;
}

/** The Quartermaster section at the top of the Guild Hall tab (#15). */
export function buildQuartermasterHTML(items: ConsumableView[], gold: number): string {
  const left = (c: ConsumableView) => {
    if (!c.unit || c.charges <= 0) return "";
    const unit = c.unit === "kills" ? (c.charges === 1 ? "kill" : "kills") : (c.charges === 1 ? "boss" : "bosses");
    return `<div class="shop-current-stat">${c.charges} ${unit} left</div>`;
  };
  const rows = items.map((c) => `<div class="prestige-item qm-item">
      <div class="prestige-item-meta">
        <div class="prestige-item-name">${c.icon} ${esc(c.name)}</div>
        <div class="prestige-item-desc">${esc(c.effect)}</div>
        ${left(c)}
      </div>
      <button class="guild-buy-btn" data-action="buy-consumable" data-id="${c.id}" ${gold < c.price ? "disabled" : ""}>${formatGold(c.price)}</button>
    </div>`).join("");
  return `<section class="quartermaster">
      <h3 class="qm-head">Quartermaster</h3>
      <p class="qm-note">Prices follow what a boss pays on your deepest floor this run.</p>
      ${rows}
    </section>
    <h3 class="qm-head">Guild upgrades</h3>`;
}

/**
 * The condensed party view's gear row: one box per slot, coloured by the
 * equipped item's quality, gold-bordered for set pieces. Hover shows the item
 * popup and a click opens the gear slot dialog, exactly as the paperdoll does.
 */
export function charGearRowHTML(equipment: Partial<Record<string, GearItemDict | null>>, charIdx: number): string {
  return ALL_SLOTS.map((slot) => {
    const item = equipment[slot];
    const label = SLOT_LABELS[slot] ?? slot;
    if (!item) {
      return `<button class="char-gear-sq empty" data-slot="${slot}" aria-label="${label}: empty" disabled></button>`;
    }
    const itemJson = encodeURIComponent(JSON.stringify(item));
    const set = item.set_name ? " set-piece" : "";
    return `<button class="char-gear-sq filled ${qualityClass(item.quality)}${set}" data-action="gear-slot-click" data-char-idx="${charIdx}" data-slot="${slot}" data-item="${itemJson}" aria-label="${label}: ${esc(item.name)}"></button>`;
  }).join("");
}

/** A skill button's contents: icon and name in separate spans, so phones can show just the icon. */
export function skillButtonHTML(label: string): string {
  const m = label.match(/^(\S+)\s+(.+)$/u);
  const iconLike = m && !/^[\p{L}\p{N}]/u.test(m[1]);
  return iconLike
    ? `<span class="skill-icon">${getSprite(m![1])}</span><span class="skill-name">${esc(m![2])}</span>`
    : `<span class="skill-name">${esc(label)}</span>`;
}

/** What a screen reader hears for a skill button, since phones show only its icon. */
export function skillAriaLabel(label: string, s: { remaining: number; isActive: boolean; onCooldown: boolean }): string {
  const name = label.replace(/^[^\p{L}\p{N}]+\s*/u, "");
  if (s.isActive) return `${name}, active`;
  if (s.onCooldown) return `${name}, ready in ${s.remaining} kill${s.remaining === 1 ? "" : "s"}`;
  return `${name}, ready`;
}

// ── Phone heroes: token row, hero bar, depth strip ──────────────────────────

/** Which hero (or the party token) the phone's Combat tab shows, and which screen. */
export type HeroScreen = "sheet" | "gear" | "runes" | "artifacts" | "loot" | "stars";
export interface HeroView { hero: number | "party"; screen: HeroScreen }
/** Screens that unlock during play. */
export interface HeroScreensAvailable { runes: boolean; artifacts: boolean; stars: boolean }

const HERO_SCREEN_LABELS: Record<HeroScreen, string> = {
  sheet: "Sheet", gear: "Gear", runes: "Runes", artifacts: "Artifacts", loot: "Loot", stars: "Stars",
};

function screensFor(hero: number | "party", avail: HeroScreensAvailable): HeroScreen[] {
  if (hero === "party") return avail.stars ? ["loot", "stars"] : ["loot"];
  return ["sheet", "gear", ...(avail.runes ? ["runes" as const] : []), ...(avail.artifacts ? ["artifacts" as const] : [])];
}

/** A valid view: a hero who exists and a screen that's unlocked, else the nearest one that is. */
export function resolveHeroView(v: HeroView, heroCount: number, avail: HeroScreensAvailable): HeroView {
  const hero = v.hero === "party" ? "party" : (v.hero >= 0 && v.hero < heroCount ? v.hero : 0);
  const screens = screensFor(hero, avail);
  return { hero, screen: screens.includes(v.screen) ? v.screen : screens[0] };
}

/** The hero index after stepping ‹ (-1) or › (+1), wrapping; from the party token, into the heroes. */
export function nextHeroIndex(from: number | "party", step: 1 | -1, heroCount: number): number {
  if (from === "party") return step > 0 ? 0 : heroCount - 1;
  return (from + step + heroCount) % heroCount;
}

/** An arc on the token's gear ring, clockwise from `from`° to `to`° (0° is the top). */
function ringArc(from: number, to: number, r = 45): string {
  const pt = (deg: number) => {
    const a = (deg - 90) * Math.PI / 180;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${pt(from)} A${r} ${r} 0 0 1 ${pt(to)}`;
}

const GEAR_SEG_GAP = 7;
/** Qualities whose names glow in text; their ring segments glow to match. */
const GLOW_FROM = QUAL.indexOf("mythic");

/**
 * A hero's nine slots as a segmented ring round their token, clockwise from
 * the top: each segment in its item's colour, set pieces edged in gold under it.
 */
function gearRingSVG(equipment: Partial<Record<string, GearItemDict | null>> | undefined): string {
  const step = 360 / ALL_SLOTS.length;
  const segs = ALL_SLOTS.map((slot, i) => {
    const item = equipment?.[slot];
    const d = ringArc(i * step + GEAR_SEG_GAP / 2, (i + 1) * step - GEAR_SEG_GAP / 2);
    if (!item) return `<path class="gear-seg empty" data-slot="${slot}" d="${d}"/>`;
    const set = item.set_name ? `<path class="gear-seg-set" data-slot="${slot}" d="${d}"/>` : "";
    const q = qualityClass(item.quality);
    const glow = (QUAL as readonly string[]).indexOf(item.quality) >= GLOW_FROM
      ? `<path class="gear-seg-glow ${q}" data-slot="${slot}" d="${d}" filter="url(#gear-glow)"/>` : "";
    return `${glow}${set}<path class="gear-seg filled ${qualityClass(item.quality)}" data-slot="${slot}" d="${d}"/>`;
  }).join("");
  return `<svg class="hero-token-gear" viewBox="0 0 100 100" aria-hidden="true">${segs}</svg>`;
}

/**
 * The token row above the dock: a medallion per hero, then the party token.
 * Each medallion rings the portrait with the hero's HP, and that with their gear.
 */
export function heroTokensHTML(party: CharDict[], selected: number | "party"): string {
  const heroes = party.map((c, i) => {
    const on = selected === i;
    const fallen = c.health <= 0 ? " fallen" : "";
    const hp = c.max_health > 0 ? Math.max(0, Math.min(1, c.health / c.max_health)) : 0;
    const worn = ALL_SLOTS.filter((s) => c.equipment?.[s]).length;
    const label = `${esc(c.name)}, ${c.character_class} level ${c.level}, ${Math.round(hp * 100)}% health, ${worn} of ${ALL_SLOTS.length} gear slots filled`;
    return `<button class="hero-token${on ? " selected" : ""}${fallen}" data-hero="${i}" aria-pressed="${on}" aria-label="${label}">
      <span class="hero-token-medal" style="--hero-hp: ${+hp.toFixed(3)}">
        ${gearRingSVG(c.equipment)}
        <span class="hero-token-hp"><img src="${HERO_IMG[c.character_class] ?? HERO_IMG.fighter}" alt=""></span>
      </span>
      <span class="hero-token-name">${esc(c.name)}</span>
    </button>`;
  }).join("");
  const on = selected === "party";
  return heroes + `<button class="hero-token party-token${on ? " selected" : ""}" data-hero="party" aria-pressed="${on}" aria-label="Party: loot and stars">
      <span class="hero-token-medal"><span class="party-token-icon" aria-hidden="true"><span class="spr spr-chest"></span></span></span>
      <span class="hero-token-name">Party</span>
    </button>`;
}

/** The bar at the top of the hero area: ‹ name ›, then the screens this hero has. */
export function heroBarHTML(party: CharDict[], v: HeroView, avail: HeroScreensAvailable): string {
  const title = v.hero === "party"
    ? `<span class="hero-bar-name">Party</span>`
    : `<span class="hero-bar-name">${esc(party[v.hero]?.name ?? "")}</span><span class="hero-bar-class">${party[v.hero]?.character_class ?? ""} lv ${party[v.hero]?.level ?? ""}</span>`;
  const arrows = party.length > 1;
  const chips = screensFor(v.hero, avail).map((s) =>
    `<button class="hero-screen-chip" data-action="hero-screen" data-screen="${s}" aria-pressed="${s === v.screen}">${HERO_SCREEN_LABELS[s]}</button>`).join("");
  // The Party token already names this view, so it gets just its screens.
  if (v.hero === "party") return `<div class="hero-screens">${chips}</div>`;
  return `<div class="hero-bar-head">
      ${arrows ? `<button class="hero-arrow" data-action="hero-prev" aria-label="Previous hero">‹</button>` : ""}
      <div class="hero-bar-title">${title}</div>
      ${arrows ? `<button class="hero-arrow" data-action="hero-next" aria-label="Next hero">›</button>` : ""}
    </div>
    <div class="hero-screens">${chips}</div>`;
}

/** The slim depth bar in the phone's enemy strip, in place of the left-hand gauge. */
export function depthStripHTML(current: number, best: number, checkpoint: number): string {
  const max = Math.max(best + 3, 10);
  const pos = (f: number) => Math.min(100, ((f - 1) / (max - 1)) * 100).toFixed(1);
  return `<span class="depth-strip-text">Floor ${current} · best ${best}${checkpoint > 1 ? ` · ⚑ ${checkpoint}` : ""}</span>
    <span class="depth-strip-track" aria-hidden="true">
      <span class="depth-strip-fill" style="width:${pos(current)}%"></span>
      <span class="depth-strip-best" style="left:${pos(best)}%"></span>
      ${checkpoint > 1 ? `<span class="depth-strip-cp" style="left:${pos(checkpoint)}%"></span>` : ""}
    </span>`;
}

/** A loot item as a small square for phones, styled like a gear slot. Tap opens its card. */
export function lootSquareHTML(item: GearItemDict, idx: number, icon: string, upgrade: boolean): string {
  const set = item.set_name ? " set-piece" : "";
  const label = `${item.name}, ${item.slot_display}${upgrade ? ", an upgrade" : ""}`;
  return `<button class="gear-pdoll-slot filled ${qualityClass(item.quality)} loot-sq${set}" data-action="loot-card" data-idx="${idx}" aria-label="${esc(label)}"><span class="gear-pdoll-icon">${getSprite(icon)}</span>${upgrade ? `<span class="loot-sq-up" aria-hidden="true">▲</span>` : ""}</button>`;
}

/** The buttons under a loot item's card on phones: the same actions as its row on desktop. */
export function lootCardActionsHTML(idx: number, sellValue: number, stash: { unlocked: boolean; full: boolean }): string {
  return `<div class="mic-actions">
      <button class="equip-btn" data-action="equip" data-idx="${idx}">Equip</button>
      <button class="sell-btn" data-action="sell" data-idx="${idx}">Sell for ${formatGold(sellValue)}</button>
      ${stash.unlocked ? `<button class="stash-loot-btn" data-action="stash-loot" data-idx="${idx}"${stash.full ? " disabled" : ""}>📦 Stash</button>` : ""}
    </div>`;
}

/** Grey squares for the free slots in the loot chest, so the phone grid keeps its size. */
export function emptyLootSquaresHTML(count: number): string {
  return `<span class="loot-sq loot-sq-empty" aria-hidden="true"></span>`.repeat(Math.max(0, count));
}

/** When Return to Town pays one more renown: "Reach floor 40 for 5 renown (1 floor to go)." */
export function renownNextLine(renown: number, nextFloor: number, best: number): string {
  const togo = Math.max(1, nextFloor - best);
  return `Reach floor ${nextFloor} for ${renown + 1} renown (${togo} floor${togo === 1 ? "" : "s"} to go).`;
}

/** The portrait for any enemy, from the creature word in its name (normal, elite or boss). */
export function enemyPortraitSrc(name: string): string {
  const noun = name.split(" ").find((w) => (ENEMY_NOUNS as readonly string[]).includes(w));
  return noun ? `monster_${noun.toLowerCase()}.png` : "";
}

/** "Aldric, level 29 fighter, best floor 44" — what a slot holds, in words. */
function slotMeta(s: Extract<SlotInfo, { name: string }>): string {
  const parts: string[] = [];
  if (s.summary) parts.push(`${esc(s.summary.hero)}, level ${s.summary.level} ${esc(s.summary.cls)}, best floor ${s.summary.best}`);
  if (s.updatedAt) parts.push(`Saved ${new Date(s.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`);
  return parts.join(". ");
}

/**
 * Settings → Cloud Save: the five slots. The one you're playing can be renamed;
 * another filled slot can be played, renamed or deleted; an empty one can hold
 * a new game or a copy of this one.
 */
export function saveSlotsHTML(slots: SlotInfo[], active: number): string {
  const btn = (action: string, slot: number, text: string, label: string, cls = "secondary-btn") =>
    `<button class="${cls}" data-action="${action}" data-slot="${slot}" aria-label="${esc(label)}">${text}</button>`;
  return slots.map((s) => {
    if (s.empty) {
      return `<li class="save-slot empty" data-slot="${s.slot}">
        <div class="save-slot-info"><span class="save-slot-name">Empty slot</span></div>
        <div class="save-slot-actions">
          ${btn("slot-new", s.slot, "New game", `Start a new game in slot ${s.slot}`)}
          ${btn("slot-copy", s.slot, "Copy this game here", `Copy this game into slot ${s.slot}`)}
        </div>
      </li>`;
    }
    const playing = s.slot === active;
    const name = esc(s.name);
    return `<li class="save-slot${playing ? " playing" : ""}" data-slot="${s.slot}">
        <div class="save-slot-info">
          <span class="save-slot-name">${name}</span>${playing ? `<span class="save-slot-tag">Playing</span>` : ""}
          <span class="save-slot-meta">${slotMeta(s)}</span>
        </div>
        <div class="save-slot-actions">
          ${playing ? "" : btn("slot-play", s.slot, "Play", `Play ${s.name}`, "secondary-btn save-slot-play")}
          ${btn("slot-rename", s.slot, "Rename", `Rename ${s.name}`)}
          ${playing ? "" : btn("slot-delete", s.slot, "Delete", `Delete ${s.name}`, "danger-btn")}
        </div>
      </li>`;
  }).join("");
}

/** The stage frame for a boss: its title, the word after "The". Files: public/frame_*.png, public/scene_*.png. */
export function bossFrame(name: string): string {
  return name.split(" ")[1].toLowerCase();
}

/** Whether the Rush tab shows at all (#19). */
export function rushUnlocked(s: GameStateDict): boolean {
  return s.dungeon_index >= RUSH_UNLOCK_DUNGEON_INDEX;
}

/** The Rush panel: the rules and rewards up front, the best rush, and the way in or out (#19). */
export function buildRushHTML(s: GameStateDict): string {
  const floor = s.rush ? s.rush.start : Math.max(1, s.highest_level - RUSH_START_BELOW);
  const ready = s.highest_level >= PRESTIGE_UNLOCK_LEVEL;
  const paid = s.rush_paid ?? 0;
  const cap = Math.floor(s.prestige_points_preview / RUSH_RENOWN_SHARE);
  const capFloor = PRESTIGE_UNLOCK_LEVEL + (RUSH_RENOWN_SHARE - 1) * FLOORS_PER_RENOWN;
  const renown = cap
    ? `Renown this run: ${s.rush_renown ?? 0} of ${cap}. One for every ${RUSH_RENOWN_SHARE} that Return to Town would pay`
    : `No renown yet: reach floor ${capFloor} this run`;
  const best = s.rush_best;
  const drop = s.loot_odds ? `a ${formatOdds(s.loot_odds.drop.total)} chance` : "the usual chance";
  const rune = (s.guild_upgrades["rune_forge"] ?? 0) > 0 ? ` and a ${formatOdds(BOSS_RUNE_CHANCE)} chance of a rune` : "";
  const button = s.rush
    ? `<button class="rush-btn" data-action="leave-rush">Leave the rush</button>`
    : `<button class="rush-btn" data-action="start-rush"${ready ? "" : " disabled"}>Start boss rush</button>`;
  return `
    <p>Bosses back to back, each a floor deeper than the last${ready ? `, from floor ${floor}` : ""}. It lasts until the party falls or you leave.</p>
    <h3>Rewards</h3>
    <ul>
      <li>Every ${RUSH_BOSSES_PER_RENOWN}th boss: +1 renown, up to this run's limit</li>
      <li>Each boss: ${drop} of a set piece${rune}</li>
      <li>No XP or gold</li>
    </ul>
    <p class="rush-note">${renown}.</p>
    <p class="rush-note">Each boss number pays once until you Return to Town.${paid ? ` Paid so far: up to boss ${paid}.` : ""}</p>
    <h3>Your run</h3>
    <ul>
      <li>Waits where you left it: floor, enemy and HP</li>
      <li>Falling here isn't a death and costs nothing</li>
      <li>The party starts at full HP and heals only as it does after any kill</li>
      <li>Away over ${RUSH_AWAY_LIMIT_MS / 60_000} minutes ends the rush; what you won stays</li>
    </ul>
    <p class="rush-best">${best?.bosses ? `Best rush: ${best.bosses} ${best.bosses === 1 ? "boss" : "bosses"}, to floor ${best.floor} of dungeon ${best.dungeon}.` : "No rush yet."}</p>
    ${button}
    ${ready || s.rush ? "" : `<p class="rush-note">Reach floor ${PRESTIGE_UNLOCK_LEVEL} this run first.</p>`}`;
}

/** The line over the fight while a rush is on. */
export function rushStatusLine(rush: NonNullable<GameStateDict["rush"]>): string {
  return `Boss rush · boss ${rush.bosses + 1} · +${rush.renown} renown`;
}
