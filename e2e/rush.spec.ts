import { expect, test } from "@playwright/test";

const SAVE = "toddpocalypse-save";

test("a boss rush sets the run aside, survives a reload and can be left", async ({ page }) => {
  page.on("pageerror", (err) => { throw err; });
  await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
  await page.goto("/");
  await page.fill("#char-name-input", "Todd");
  await page.click("#start-btn");
  await expect(page.locator('[data-stab="rush"]')).toBeHidden();

  // A run that has earned the rush: dungeon 3, three returns, floor 30.
  await page.evaluate((key) => {
    const d = JSON.parse(localStorage.getItem(key)!);
    Object.assign(d, { dungeon_index: 2, total_prestiges: 3, highest_level: 30, dungeon_level: 30, lifetime_kills: 100 });
    d.party[0].health = d.party[0].max_health = 1e9;
    localStorage.setItem(key, JSON.stringify(d));
  }, SAVE);
  // Saved again on the way out, so the edit is made with the game closed.
  const edited = await page.evaluate((key) => localStorage.getItem(key)!, SAVE);
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(key, value);
    }
  }, [SAVE, edited]);
  await page.reload();

  const runEnemy = await page.locator("#enemy-name").textContent();
  await page.click('[data-stab="rush"]');
  await page.click('[data-action="start-rush"]');
  await expect(page.locator("#rush-status")).toContainText("boss 1");
  const boss = await page.locator("#enemy-name").textContent();
  expect(boss).not.toBe(runEnemy);

  await page.reload();
  await expect(page.locator("#rush-status")).toContainText("boss 1");
  await expect(page.locator("#enemy-name")).toHaveText(boss!);

  await page.click('#rush-bar [data-action="leave-rush"]');
  await expect(page.locator("#rush-bar")).toBeHidden();
  await expect(page.locator("#enemy-name")).toHaveText(runEnemy!);
});
