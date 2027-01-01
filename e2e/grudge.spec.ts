import { expect, test } from "@playwright/test";

// The grudge, from a save to the odds the player can open.

const SAVE = "toddpocalypse-save";

test("the odds show the grudge held against the deepest floor", async ({ page }) => {
  page.on("pageerror", (err) => { throw err; });
  await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
  await page.clock.install();
  await page.goto("/");
  await page.fill("#char-name-input", "Todd");
  await page.click("#start-btn");
  // The page saves on its way out, so the change goes in as the next one loads.
  const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE);
  Object.assign(save, { highest_level: 23, death_floors: { 20: 4, 23: 2 } });
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [SAVE, JSON.stringify(save)]);
  await page.reload();
  await page.click('[data-stab="loot"]');
  await page.click("#drop-chart-btn");
  await expect(page.locator("#drop-chart-body")).toContainText("6% of drops roll 4 floors deeper: the party's grudge against floor 23, until its boss falls.");
});
