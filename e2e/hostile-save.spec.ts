import { expect, test } from "@playwright/test";
import { gearedSave, openWithSave } from "./helpers";

// A save file can be shared and imported, so its text is a stranger's text. The
// sign-in token sits in the same browser storage; none of it may run as code.
const HTML = `"><img src=x onerror="window.__ran=1">`;

test("text in a save is shown as text, never run", async ({ page }) => {
  const save = gearedSave();
  const hero = save.party[0];
  const upgrades = save.upgrades[hero.name];
  hero.name = `Eve${HTML}`;
  save.upgrades = { [hero.name]: upgrades };
  save.log = [`Log${HTML}`];
  save.enemy.name += HTML;
  save.earned_title = `Title${HTML}`;
  for (const item of Object.values(hero.equipment)) {
    if (item) { item.adjective += HTML; item.item_type += HTML; }
  }
  await openWithSave(page, save);

  await expect(page.locator(".char-name").first()).toHaveText(hero.name);
  await page.locator(".char-name").first().hover();
  await page.click("#version-btn");
  expect(await page.locator("img[src=x]").count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __ran?: number }).__ran)).toBeUndefined();
});

test("a hero named with punctuation keeps their name and can be upgraded", async ({ page }) => {
  const save = gearedSave();
  const name = `<3 "Tom" & O'Neil`;
  save.upgrades = { [name]: save.upgrades[save.party[0].name] };
  save.party[0].name = name;
  save.gold = 1e6;
  await openWithSave(page, save);
  await expect(page.locator(".char-name").first()).toHaveText(name);
  await page.locator(`#upgrade-cards [data-action="upgrade"][data-type="hp"]`).first().click();
  await expect.poll(() => page.evaluate((n) =>
    JSON.parse(localStorage.getItem("toddpocalypse-save")!).upgrades[n]?.hp.level, name)).toBe(1);
});
