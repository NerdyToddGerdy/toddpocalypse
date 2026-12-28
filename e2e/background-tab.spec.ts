import { expect, test } from "@playwright/test";
import { gearedSave, openWithSave, storedSave } from "./helpers";

// Browsers fire a hidden tab's timers once a second, then as rarely as once a
// minute. clock.fastForward() is that case exactly: time jumps, and each due
// timer fires once.

test("the party keeps fighting at full speed while the tab's timers are throttled", async ({ page }) => {
  await page.clock.install();
  const save = gearedSave();
  // An enemy that can't die or hit back, so the damage dealt can be read off it.
  Object.assign(save.enemy, { hp: 1e6, max_hp: 1e6, attack_dps: 0, is_boss: false, is_elite: false });
  save.guild_upgrades = { ...save.guild_upgrades, auto_attack: 1 };
  save.saved_at = 0;
  await page.addInitScript(() => localStorage.setItem("autoAttack", "1"));
  await openWithSave(page, save);
  await expect(page.locator("#enemy-hp-text")).toContainText("/");

  await page.clock.fastForward(60_000);
  await page.clock.fastForward(60_000);

  const after = await storedSave(page);
  expect(after.enemy.name).toBe(save.enemy.name);
  expect((after.lifetime_clicks ?? 0) - (save.lifetime_clicks ?? 0)).toBeGreaterThanOrEqual(119);
  // Two minutes of the hero's own DPS, before crits and upgrades add to it.
  expect(1e6 - after.enemy.hp).toBeGreaterThan(save.party[0].dps * 115);
});

test("waking after hours pays idle gold for the time away and says so", async ({ page }) => {
  await page.clock.install();
  const save = gearedSave();
  Object.assign(save.enemy, { hp: 1e6, max_hp: 1e6, attack_dps: 0, is_boss: false, is_elite: false });
  save.saved_at = 0;
  save.gold = 0;
  save.idle_gold_rate = 1;
  await openWithSave(page, save);
  await expect(page.locator("#enemy-hp-text")).toContainText("/");

  await page.clock.fastForward(2 * 3_600_000);

  await expect(page.locator("#combat-log")).toContainText("Welcome back. You were away 1h 55m");
  const after = await storedSave(page);
  expect(after.gold).toBeGreaterThanOrEqual(7_199);
  expect(after.gold).toBeLessThan(7_300);
});
