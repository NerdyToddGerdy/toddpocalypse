import { describe, expect, it } from "vitest";
import { GameState, RUSH_AWAY_LIMIT_MS, RUSH_BOSSES_PER_RENOWN } from "../src/engine.js";
import { mulberry32 } from "../src/rng.js";
import { parseSave } from "../src/save-text.js";
import { buildRushHTML, rushUnlocked } from "../src/ui/html.js";

/** Dungeon 3, three returns, floor 30 reached: a party that can rush. Floor 55 pays up to 2 renown. */
function ready(seed = 1): GameState {
  const gs = new GameState("Hero", "fighter", mulberry32(seed));
  gs.dungeonIndex = 2;
  gs.totalPrestiges = 3;
  gs.highestLevel = 30;
  gs.dungeonLevel = 25;
  gs.floorKills = 2;
  gs.gold = 500;
  return gs;
}

/** Beats the boss on screen. */
function fell(gs: GameState): void {
  gs.enemy.hp = 0;
  gs.onEnemyDeath();
}

const reload = (gs: GameState) => GameState.fromDict(parseSave(gs.saveJson()));

describe("unlock", () => {
  it("needs dungeon 3, three returns and floor 20 this run", () => {
    for (const lock of [(g: GameState) => { g.dungeonIndex = 1; }, (g: GameState) => { g.totalPrestiges = 2; }, (g: GameState) => { g.highestLevel = 19; }]) {
      const gs = ready();
      lock(gs);
      gs.startRush();
      expect(gs.rush).toBeNull();
    }
    const gs = ready();
    gs.startRush();
    expect(gs.rush?.start).toBe(20);
    expect(gs.enemy.isBoss).toBe(true);
    expect(gs.enemy.level).toBe(20);
  });
});

describe("the normal run during a rush", () => {
  it("is put back exactly, however the rush ends", () => {
    for (const end of [(g: GameState) => { g.leaveRush(); }, (g: GameState) => { g.onPlayerDeath(); }]) {
      const gs = ready();
      const hero = gs.party.team[0];
      hero.health = hero.maxHealth / 4;
      gs.enemy.hp -= 1;
      gs.killStreak = 7;
      gs.bossEncounterTime = 9;
      gs.activeEffects = { skill_battle_cry: 2 };
      const enemy = gs.enemy, hp = enemy.hp;
      gs.startRush();
      expect(hero.health).toBe(hero.maxHealth);
      fell(gs);
      end(gs);
      expect(gs.rush).toBeNull();
      expect(gs.enemy).toBe(enemy);
      expect(gs.enemy.hp).toBe(hp);
      expect(hero.health).toBe(hero.maxHealth / 4);
      expect([gs.dungeonLevel, gs.floorKills, gs.killStreak, gs.deaths, gs.kills, gs.bossEncounterTime, gs.highestLevel])
        .toEqual([25, 2, 7, 0, 0, 9, 30]);
      expect(gs.activeEffects).toEqual({ skill_battle_cry: 2 });
    }
  });

  it("a wipe in the rush, from the live fight, costs no death", () => {
    const gs = ready();
    gs.startRush();
    for (let i = 0; i < 2000 && gs.rush; i++) gs.tick(0.1);
    expect(gs.rush).toBeNull();
    expect(gs.deaths).toBe(0);
    expect(gs.dungeonLevel).toBe(25);
  });

  it("pays no gold or XP", () => {
    const gs = ready();
    const xp = gs.party.team[0].xp;
    gs.startRush();
    for (let i = 0; i < 6; i++) fell(gs);
    expect(gs.gold).toBe(500);
    expect(gs.party.team[0].xp).toBe(xp);
    expect(gs.party.team[0].level).toBe(1);
  });

  it("does not hurry skill cooldowns, and keeps a skill used in the rush used", () => {
    const gs = ready();
    gs.skillCooldowns = { skill_battle_cry: 3 };
    gs.startRush();
    gs.skillCooldowns.skill_consecrate = 30;
    for (let i = 0; i < 5; i++) fell(gs);
    gs.leaveRush();
    expect(gs.skillCooldowns).toEqual({ skill_battle_cry: 3, skill_consecrate: 25 });
  });
});

describe("rewards", () => {
  it("each boss is a floor deeper than the last", () => {
    const gs = ready();
    gs.startRush();
    fell(gs);
    fell(gs);
    expect(gs.enemy.level).toBe(22);
  });

  it(`gives 1 renown every ${RUSH_BOSSES_PER_RENOWN} bosses, and records the best`, () => {
    const gs = ready();
    gs.highestLevel = 55;
    gs.dungeonLevel = 25;
    gs.startRush();
    for (let i = 0; i < 11; i++) fell(gs);
    expect(gs.prestigePoints).toBe(2);
    expect(gs.rushBest).toEqual({ bosses: 11, floor: 55, dungeon: 3 });
  });

  it("pays each boss number once a run", () => {
    const gs = ready();
    gs.highestLevel = 75;
    gs.guildUpgrades.rune_forge = 1;
    gs.startRush();
    for (let i = 0; i < 10; i++) fell(gs);
    gs.leaveRush();
    const before = [gs.prestigePoints, gs.lootPool.length, gs.runeInventory.length, gs.lifetimeBossKills];
    gs.startRush();
    for (let i = 0; i < 10; i++) fell(gs);
    expect([gs.prestigePoints, gs.lootPool.length, gs.runeInventory.length, gs.lifetimeBossKills]).toEqual(before);
    for (let i = 0; i < 5; i++) fell(gs);
    expect(gs.prestigePoints).toBe(before[0] + 1);
  });

  it("never pays more than a quarter of what Return to Town would", () => {
    for (const [floor, most] of [[20, 0], [30, 0], [35, 1], [55, 2]]) {
      const gs = ready();
      gs.highestLevel = floor;
      for (let run = 0; run < 3; run++) {
        gs.startRush();
        for (let i = 0; i < 40; i++) fell(gs);
        gs.leaveRush();
      }
      expect(gs.prestigePoints).toBe(most);
      expect(reload(gs).rushRenown).toBe(most);
    }
  });

  it("climbing further later raises the limit", () => {
    const gs = ready();
    gs.startRush();
    for (let i = 0; i < 10; i++) fell(gs);
    gs.leaveRush();
    gs.highestLevel = 35;
    gs.startRush();
    for (let i = 0; i < 5; i++) fell(gs);
    expect(gs.prestigePoints).toBe(1);
  });

  it("leaving and reloading doesn't pay again, a Return to Town does", () => {
    let gs = ready();
    gs.startRush();
    for (let i = 0; i < 5; i++) fell(gs);
    gs.leaveRush();
    gs = reload(gs);
    expect(gs.rushPaid).toBe(5);
    gs.prestige();
    expect(gs.rushPaid).toBe(0);
    expect(gs.rushBest.bosses).toBe(5);
  });
});

describe("prestige, venture and retiring during a rush", () => {
  it("Return to Town ends the rush, keeps its renown, then resets the run", () => {
    const gs = ready();
    gs.highestLevel = 35;
    gs.startRush();
    for (let i = 0; i < 5; i++) fell(gs);
    const preview = gs.prestigePointsPreview();
    gs.prestige();
    expect(gs.rush).toBeNull();
    expect(gs.enemy.isBoss).toBe(false);
    expect(gs.dungeonLevel).toBe(1);
    expect(gs.prestigePoints).toBe(1 + preview);
  });

  it("auto-prestige waits for the rush to end", () => {
    const gs = ready();
    gs.autoPrestigeEnabled = true;
    gs.autoPrestigeThreshold = 1;
    gs.startRush();
    gs.tick(0.1);
    expect(gs.rush).not.toBeNull();
    expect(gs.totalPrestiges).toBe(3);
    gs.leaveRush();
    gs.tick(0.1);
    expect(gs.totalPrestiges).toBe(4);
  });

  it("venture and retire clear the rush", () => {
    for (const go of [(g: GameState) => { g.venture(); }, (g: GameState) => { g.retireHero(); }]) {
      const gs = ready();
      gs.highestLevel = 200;
      gs.startRush();
      go(gs);
      expect(gs.rush).toBeNull();
      expect(gs.rushPaid).toBe(0);
    }
  });
});

describe("reload, time away and saves", () => {
  it("a reload mid-rush resumes the same boss, and can't heal or reset it", () => {
    const gs = ready();
    const runEnemy = gs.enemy;
    gs.startRush();
    fell(gs);
    gs.enemy.hp -= 100;
    gs.bossEncounterTime = 4;
    gs.party.team[0].health -= 30;
    const after = reload(gs);
    expect(after.enemy).toEqual(expect.objectContaining({ name: gs.enemy.name, hp: gs.enemy.hp, isBoss: true }));
    expect(after.rush?.bosses).toBe(1);
    expect(after.bossEncounterTime).toBe(4);
    expect(after.party.team[0].health).toBe(gs.party.team[0].health);
    after.leaveRush();
    expect(after.enemy.name).toBe(runEnemy.name);
    expect(after.dungeonLevel).toBe(25);
  });

  it("the save's enemy stays the run's, so an older version reads the run intact", () => {
    const gs = ready();
    const runEnemy = gs.enemy;
    gs.startRush();
    const d = JSON.parse(gs.saveJson());
    expect(d.enemy.name).toBe(runEnemy.name);
    expect(d.enemy.is_boss).toBe(false);
    expect(JSON.parse(gs.respond()).enemy.name).toBe(gs.enemy.name);
    expect(JSON.parse(gs.respond()).monsters_left).toBe(0);
  });

  it("a short gap keeps the rush and fights nothing; a long one ends it", () => {
    const gs = ready();
    gs.party.team[0].dps = 1e6;
    gs.highestLevel = 35;
    gs.startRush();
    for (let i = 0; i < 5; i++) fell(gs);
    expect(gs.applyAway(RUSH_AWAY_LIMIT_MS).kills).toBe(0);
    expect(gs.rush?.bosses).toBe(5);
    const report = gs.applyAway(3_600_000);
    expect(gs.rush).toBeNull();
    expect(gs.prestigePoints).toBe(1);
    expect(report.floor).toBeLessThanOrEqual(25);
  });

  it("says how it ended once, in the live snapshot only", () => {
    const gs = ready();
    gs.startRush();
    const s = JSON.parse(gs.leaveRush());
    expect(s.rush_report).toBe("You left the rush after 0 bosses: +0 renown, 0 items, 0 runes.");
    expect(JSON.parse(gs.respond()).rush_report).toBeUndefined();
    expect(gs.saveJson()).not.toContain("rush_report");
  });

  it("a save from before the rush loads with none", () => {
    const d = JSON.parse(ready().saveJson());
    delete d.rush_paid;
    delete d.rush_renown;
    delete d.rush_best;
    const gs = GameState.fromDict(d);
    expect([gs.rush, gs.rushPaid, gs.rushBest.bosses]).toEqual([null, 0, 0]);
    expect(gs.enemy.name).toBe(d.enemy.name);
  });

  it("drops a rush from a save that makes no sense, keeping the run", () => {
    const gs = ready();
    gs.startRush();
    const good = gs.saveJson();
    for (const bad of [5, "x", {}, { boss: null }, { boss: { name: 1 } }, { ...JSON.parse(good).rush, start: -3 }, { ...JSON.parse(good).rush, held: null }]) {
      const loaded = GameState.fromDict({ ...JSON.parse(good), rush: bad, rush_paid: "lots", rush_best: "<b>" });
      expect(loaded.rush).toBeNull();
      expect(loaded.rushPaid).toBe(0);
      expect(loaded.rushBest.bosses).toBe(0);
      expect(loaded.enemy.isBoss).toBe(false);
    }
  });

  it("never draws markup from an imported rush", () => {
    const gs = ready();
    gs.startRush();
    const d = JSON.parse(gs.saveJson());
    d.rush.boss.name = "<img src=x onerror=alert(1)>";
    d.rush_best = { bosses: "<img>", floor: "<img>", dungeon: "<img>" };
    d.rush_paid = "<img>";
    d.rush_renown = "<img>";
    const loaded = GameState.fromDict(parseSave(JSON.stringify(d)));
    expect(loaded.enemy.name).not.toContain("<");
    expect(buildRushHTML(JSON.parse(loaded.respond()))).not.toContain("<img");
  });
});

describe("panel", () => {
  it("shows the rewards and rules before starting, and the way out during", () => {
    const gs = ready();
    let html = buildRushHTML(JSON.parse(gs.respond()));
    expect(html).toContain("Every 5th boss: +1 renown");
    expect(html).toContain("from floor 20");
    expect(html).toContain("No rush yet.");
    expect(html).toContain(`data-action="start-rush">`);
    html = buildRushHTML(JSON.parse(gs.startRush()));
    expect(html).toContain(`data-action="leave-rush"`);
  });

  it("disables Start until floor 20, and hides until unlocked", () => {
    const gs = ready();
    gs.highestLevel = 5;
    expect(buildRushHTML(JSON.parse(gs.respond()))).toContain(`data-action="start-rush" disabled`);
    gs.totalPrestiges = 0;
    expect(rushUnlocked(JSON.parse(gs.respond()))).toBe(false);
  });
});
