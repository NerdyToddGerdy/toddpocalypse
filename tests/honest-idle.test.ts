import { describe, expect, it } from "vitest";
import { ELITE_RUNE_CHANCE, GameState, OFFLINE_GOLD_CAP_SECONDS, PLUNDERER_RUNE_MULT } from "../src/engine.js";
import { Character } from "../src/character.js";
import { GearItem, type Slot } from "../src/gear.js";
import { chooseSave } from "../src/cloud.js";
import { mulberry32 } from "../src/rng.js";
import { RUNE_DEFS } from "../src/data/town.js";

const gear = (stats: object, slot: Slot = "main_hand", set?: string) =>
  new GearItem(slot, "sword", "divine", "ruin", stats, 1, set);
const reload = (gs: GameState) => GameState.fromDict(JSON.parse(gs.saveJson()));
function levelTo(c: Character, level: number): void {
  while (c.level < level) { c.xp = c.xpToNext; c.levelUp(); }
}
const lifetime = (gs: GameState) => [gs.toDict().lifetime_kills, gs.toDict().lifetime_deaths];

describe("lifetime totals", () => {
  it("stay the same across reloads", () => {
    let gs = new GameState("Hero", "fighter");
    gs.kills = 100; gs.deaths = 5;
    for (let i = 0; i < 3; i++) gs = reload(gs);
    expect(lifetime(gs)).toEqual([100, 5]);
  });
  it("keep a run's kills through a wipe", () => {
    const gs = new GameState("Hero", "fighter");
    gs.kills = 100;
    gs.onPlayerDeath();
    expect(lifetime(gs)).toEqual([100, 1]);
  });
  it("keep a run's kills and deaths through a venture", () => {
    const gs = new GameState("Hero", "fighter");
    gs.kills = 100; gs.deaths = 5; gs.highestLevel = 40;
    gs.venture();
    expect(lifetime(gs)).toEqual([100, 5]);
  });
});

describe("chooseSave: two saves of the same game", () => {
  const save = (kills: number, at: number) => JSON.stringify({ lifetime_kills: kills, saved_at: at });
  it("keeps the save with more kills", () => {
    expect(chooseSave(save(10, 1), save(5, 9))).toBe(save(10, 1));
    expect(chooseSave(save(5, 9), save(10, 1))).toBe(save(10, 1));
  });
  it("on equal kills keeps the later save, so a purchase isn't undone", () => {
    expect(chooseSave(save(10, 9), save(10, 1))).toBe(save(10, 9));
    expect(chooseSave(save(10, 1), save(10, 9))).toBe(save(10, 9));
  });
  it("prefers the newer save after a wipe", () => {
    const gs = new GameState("Hero", "fighter");
    gs.kills = 100;
    const cloud = JSON.stringify({ ...gs.toDict(), saved_at: 1 });
    gs.onPlayerDeath();
    const local = JSON.stringify({ ...gs.toDict(), saved_at: 2 });
    expect(chooseSave(local, cloud)).toBe(local);
  });
});

describe("levels and gear", () => {
  it.each(["fighter", "rogue", "mage", "ranger", "druid"])("levelling a %s never multiplies worn gear or runes", (cls) => {
    const bare = new Character("a", cls); levelTo(bare, 20);
    const worn = new Character("b", cls);
    worn.equipItem(gear({ dps: 100 }));
    worn.applyRune("chest", RUNE_DEFS.striking_lesser);
    levelTo(worn, 20);
    expect(worn.dps).toBeCloseTo(bare.dps + 108);
    worn.unequipItem("main_hand"); worn.removeRune("chest");
    expect(worn.dps).toBeCloseTo(bare.dps);
  });
  it("Battle Standard doesn't multiply a companion's gear", () => {
    const gs = new GameState("Hero", "fighter");
    const ally = new Character("Ash", "rogue");
    gs.party.addPlayer(ally);
    gs.upgrades.Ash = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
    ally.equipItem(gear({ dps: 100 }));
    gs.party.team[0].pendingPartyAbilities.push("battle_standard");
    ally.xpMultiplier = 0;
    gs.onEnemyDeath();
    expect(ally.dps).toBeCloseTo(1.5 * 1.1 + 100);
  });
  it("Iron Skin adds to worn defense instead of replacing it", () => {
    const c = new Character("a", "fighter");
    c.equipItem(gear({ defense: 0.1 }));
    levelTo(c, 5);
    expect(c.damageReduction).toBeCloseTo(0.3);
  });
});

describe("venture", () => {
  it("keeps the lead's artifacts, and returns companions' artifacts and every socketed rune", () => {
    const gs = new GameState("Hero", "fighter");
    const ally = new Character("Ash", "rogue");
    gs.party.addPlayer(ally);
    gs.upgrades.Ash = { dps: 0, xp: 0, click: 0, hp: 0, defense: 0 };
    gs.party.team[0].artifactSlots[0] = { id: "bloodstone", level: 3, fuel: 1 };
    ally.artifactSlots[1] = { id: "greed_idol", level: 2, fuel: 0 };
    ally.applyRune("chest", RUNE_DEFS.striking_lesser);
    gs.highestLevel = 40;
    gs.venture();
    expect(gs.party.team[0].artifactSlots[0]).toEqual({ id: "bloodstone", level: 3, fuel: 1 });
    expect(gs.artifactInventory).toEqual([{ id: "greed_idol", level: 2, fuel: 0 }]);
    expect(gs.runeInventory.map(r => r.id)).toEqual(["striking_lesser"]);
  });
});

describe("three-piece set effects", () => {
  const wear = (gs: GameState, set: string, slots: Slot[]) =>
    slots.forEach(s => { gs.party.team[0].inventory.slots[s] = gear({}, s, set); });
  it("Warlord's Grasp resets skill cooldowns when a boss falls, at three pieces only", () => {
    for (const [slots, left] of [[["main_hand", "chest"], 9], [["main_hand", "chest", "helmet"], undefined]] as [Slot[], number | undefined][]) {
      const gs = new GameState("Hero", "fighter");
      wear(gs, "Warlord's Grasp", slots);
      gs.skillCooldowns = { skill_battle_cry: 10 };
      gs.enemy.isBoss = true;
      gs.onEnemyDeath();
      expect(gs.skillCooldowns.skill_battle_cry).toBe(left);
    }
  });
  it("Plunderer's Kit raises the elite rune chance", () => {
    const rate = (set: boolean) => {
      const gs = new GameState("Hero", "fighter", mulberry32(7));
      gs.guildUpgrades.rune_forge = 1;
      if (set) wear(gs, "Plunderer's Kit", ["main_hand", "ring1", "ring2"]);
      for (let i = 0; i < 4000; i++) { gs.dungeonLevel = 1; gs.floorKills = 0; gs.enemy.isElite = true; gs.enemy.isBoss = false; gs.onEnemyDeath(); }
      return gs.runeInventory.length / 4000;
    };
    expect(rate(false)).toBeCloseTo(ELITE_RUNE_CHANCE, 1);
    expect(rate(true)).toBeCloseTo(ELITE_RUNE_CHANCE * PLUNDERER_RUNE_MULT, 1);
  });
});

describe("hero names", () => {
  it("a companion never shares the hero's name, or their upgrades", () => {
    const gs = new GameState("Cade", "rogue");
    gs.prestigePoints = 50;
    gs.buyPrestigeUpgrade("party_slot_2", "fighter");
    expect(new Set(gs.party.team.map(c => c.name)).size).toBe(2);
    expect(Object.keys(gs.upgrades)).toHaveLength(2);
    gs.highestLevel = 20;
    gs.prestige();
    expect(new Set(gs.party.team.map(c => c.name)).size).toBe(2);
  });
  it("separates two heroes who already share a name in a save", () => {
    const gs = new GameState("Cade", "rogue");
    gs.party.addPlayer(new Character("Cade", "fighter"));
    gs.upgrades.Cade.dps = 4;
    const back = reload(gs);
    expect(back.party.team.map(c => c.name)).toEqual(["Cade", "Cade II"]);
    expect(back.upgrades["Cade II"].dps).toBe(4);
  });
});

describe("after a wipe", () => {
  it("the next enemy belongs to this dungeon, and isn't enraged", () => {
    const gs = new GameState("Hero", "fighter");
    gs.dungeonIndex = 5; gs.checkpointLevel = 20; gs.dungeonLevel = 24; gs.bossEncounterTime = 60;
    gs.onPlayerDeath();
    expect(gs.enemy.attack_dps).toBeCloseTo(Math.round(20 ** 1.3 * 4 * 3 * 10) / 10);
    expect(gs.bossEnrageMult).toBe(1);
  });
});

describe("advance: catching up a throttled tab", () => {
  it("matches the same time ticked live", () => {
    const make = () => { const gs = new GameState("Hero", "fighter", mulberry32(3)); gs.party.team[0].equipItem(gear({ dps: 30 })); return gs; };
    const live = make(), late = make();
    for (let i = 0; i < 300; i++) live.tick(0.1);
    late.advance(30);
    expect(late.party.team[0].xp).toBe(live.party.team[0].xp);
    expect([late.kills, late.gold, late.dungeonLevel]).toEqual([live.kills, live.gold, live.dungeonLevel]);
  });
});

describe("time away", () => {
  const armed = () => { const gs = new GameState("Hero", "fighter", mulberry32(3)); gs.party.team[0].equipItem(gear({ dps: 300 })); return gs; };
  it("a hero with no gear earns nothing: the first fight takes clicking", () => {
    const gs = new GameState("Hero", "fighter");
    expect(gs.applyAway(3600_000)).toMatchObject({ gold: 0, kills: 0, levels: 0 });
    expect(gs.toDict().lifetime_kills).toBe(0);
  });
  it("earns XP, gold and loot without moving floor, dying or losing HP", () => {
    const gs = armed();
    gs.dungeonLevel = gs.highestLevel = 8;
    const hp = gs.party.team[0].health;
    const r = gs.applyAway(3600_000);
    expect(r.kills).toBeGreaterThan(0);
    expect(r.gold).toBeGreaterThan(0);
    expect(gs.party.team[0].level).toBe(1 + r.levels);
    expect(gs.lootPool.length).toBe(r.items);
    expect(gs.lootPool.length).toBeLessThanOrEqual(gs.lootMax);
    expect([gs.dungeonLevel, gs.highestLevel, gs.deaths]).toEqual([8, 8, 0]);
    expect(gs.party.team[0].health).toBeGreaterThanOrEqual(hp);
    expect(gs.toDict().lifetime_kills).toBe(r.kills);
  });
  it("stops at the cap", () => {
    const a = armed().applyAway(OFFLINE_GOLD_CAP_SECONDS * 1000);
    const b = armed().applyAway(OFFLINE_GOLD_CAP_SECONDS * 5000);
    expect(b).toEqual(a);
  });
  it("earns less than watching does", () => {
    const live = armed(), away = armed();
    live.advance(600);
    away.applyAway(600_000);
    expect(away.party.team[0].level).toBeLessThan(live.party.team[0].level);
  });
  it("doesn't use temporary boosts, or spend them", () => {
    const plain = armed(), boosted = armed();
    boosted.consumableCharges.whetstone = 10;
    expect(boosted.applyAway(600_000)).toEqual(plain.applyAway(600_000));
    expect(boosted.consumableCharges.whetstone).toBe(10);
  });
});
