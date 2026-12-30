import { expect, test, type Page } from "@playwright/test";

// Time in a real page: the timer that drives the fight stops when a device sleeps,
// and slows when a tab is hidden. The clock doesn't.

const SAVE = "toddpocalypse-save";

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => { throw err; });
  await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
  await page.clock.install();
  await page.goto("/");
  await page.fill("#char-name-input", "Todd");
  await page.click("#start-btn");
});

const saved = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE);

/** Clicks until loot drops, then equips it. */
async function arm(page: Page): Promise<void> {
  await page.click('[data-stab="loot"]');
  for (let i = 0; i < 400 && await page.locator(".equip-all-btn").isDisabled(); i++) {
    await page.click("#attack-btn");
  }
  await page.click(".equip-all-btn");
  await expect(page.locator("#first-steps")).toBeHidden();
}

test("a new game waits for the first strike", async ({ page }) => {
  await expect(page.locator("#first-steps")).toContainText("Tap Attack");
  await expect(page.locator("#stat-party-dps")).toHaveText("0");
  await page.clock.runFor(60_000);
  await expect(page.locator("#stat-deaths")).toHaveText("0");
  await expect(page.locator("#stat-party-hp")).toHaveText("100/100");
});

test("a game left open on a sleeping device catches up when it wakes", async ({ page }) => {
  await arm(page);
  const before = await saved(page);
  await page.clock.fastForward(3_600_000);
  await page.clock.runFor(200);
  await expect(page.locator("#achievement-toast-container")).toContainText("Your party held floor");
  await page.clock.runFor(6_000);
  expect((await saved(page)).lifetime_kills).toBeGreaterThan(before.lifetime_kills + 20);
});

test("reloading leaves lifetime kills alone", async ({ page }) => {
  await arm(page);
  const before = await saved(page);
  for (let i = 0; i < 2; i++) await page.reload();
  await expect(page.locator("#creation-overlay")).toBeHidden();
  await page.clock.runFor(100);
  await page.click("#attack-btn");
  expect((await saved(page)).lifetime_kills).toBeLessThanOrEqual(before.lifetime_kills + 1);
});
