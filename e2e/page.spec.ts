import { expect, test, type Page } from "@playwright/test";

async function start(page: Page): Promise<void> {
  await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
  await page.goto("/");
  await page.fill("#char-name-input", "Todd");
  await page.click("#start-btn");
}

test("a newer version offers to load itself, and keeps the game", async ({ page }) => {
  await page.route("**/version.json", (route) => route.fulfill({ json: { version: "v99.0.0" } }));
  await start(page);
  await expect(page.locator("#update-btn")).toHaveText("v99.0.0 is out. Tap to load it");
  await page.click("#update-btn");
  await page.waitForLoadState();
  await expect(page.locator("body")).toContainText("Todd");
  await expect(page.locator("#creation-overlay")).toBeHidden();
});

test("the current version says nothing", async ({ page }) => {
  const answered = page.waitForResponse("**/version.json");
  await start(page);
  await answered;
  await expect(page.locator("#update-btn")).toHaveCount(0);
});

/** Opens a save whose current enemy is this one. */
async function meet(page: Page, enemy: object): Promise<void> {
  await start(page);
  await page.click("#attack-btn");
  await page.evaluate((e) => {
    const key = "toddpocalypse-save";
    const save = JSON.parse(localStorage.getItem(key)!);
    Object.assign(save.enemy, { hp: 1e6, max_hp: 2e6, attack_dps: 0 }, e);
    const write = Storage.prototype.setItem;
    write.call(localStorage, key, JSON.stringify(save));
    Storage.prototype.setItem = () => {}; // the page's own saves must not replace it before the reload
  }, enemy);
  await page.reload();
}

for (const [name, height] of [["a tall phone", 844], ["a short phone", 553]] as const) {
  test(`a boss's frame spans ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height });
    await meet(page, { name: "The Dread Troll King", is_boss: true });
    await expect(page.locator("#stage-frame-wide")).toHaveAttribute("src", "scene_dread.png");
    await expect.poll(async () => (await page.locator("#stage-frame-wide").boundingBox())?.width).toBe(375);
  });
}

for (const elite of [false, true]) {
  test(`${elite ? "an elite" : "an ordinary enemy"} has no frame`, async ({ page }) => {
    await meet(page, { name: `${elite ? "Elite " : ""}Vile Troll`, is_boss: false, is_elite: elite });
    await expect(page.locator("#enemy-name")).toContainText("Vile Troll");
    await expect(page.locator("#stage-frame-tall")).toBeHidden();
    await expect(page.locator("#stage-frame-wide")).toBeHidden();
  });
}
