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

/** How much of the boss's portrait lies under solid parts of its frame. The portrait fades out toward an oval edge, so only the oval counts. */
async function coveredShare(page: Page, frame: string): Promise<number> {
  return page.evaluate(async (sel) => {
    const img = document.querySelector<HTMLImageElement>(sel)!;
    await img.decode();
    const f = img.getBoundingClientRect(), p = document.getElementById("monster-portrait")!.getBoundingClientRect();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    let covered = 0, total = 0;
    for (let u = -1; u <= 1; u += 0.05) for (let v = -1; v <= 1; v += 0.05) {
      if (u * u + v * v > 0.8) continue;
      const x = p.x + p.width * (u + 1) / 2, y = p.y + p.height * (v + 1) / 2;
      total++;
      const sx = Math.floor((x - f.x) / f.width * canvas.width), sy = Math.floor((y - f.y) / f.height * canvas.height);
      if (ctx.getImageData(sx, sy, 1, 1).data[3] > 128) covered++;
    }
    return covered / total;
  }, frame);
}

for (const [name, height] of [["a tall phone", 844], ["a short phone", 553]] as const) {
  test(`a boss's frame spans ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height });
    await meet(page, { name: "The Dread Troll King", is_boss: true });
    await expect(page.locator("#stage-frame-wide")).toHaveAttribute("src", "scene_dread.png");
    await expect.poll(async () => (await page.locator("#stage-frame-wide").boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(375);
    expect(await coveredShare(page, "#stage-frame-wide")).toBeLessThan(0.05);

    // It spreads over its neighbours without hiding their text or moving anything.
    await page.waitForTimeout(700); // the frame closes in on arrival
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const frame = await box("#stage-frame-wide"), stage = await box("#monster-portrait-wrap");
    const stats = await box("#stat-kills"), title = await box("#enemy-name");
    expect(frame.y).toBeLessThan(stage.y);
    expect(frame.y + frame.height).toBeGreaterThan(stage.y + stage.height);
    expect(frame.y).toBeGreaterThanOrEqual(stats.y + stats.height - 3);
    expect(frame.y + frame.height).toBeLessThanOrEqual(title.y + 6);
    const onTop = (sel: string) => page.locator(sel).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    expect(await onTop(".hero-token")).toBe(true);
    await page.click("#header-avatar-btn");
    expect(await onTop('#profile-picker-dropdown [data-action="open-customize-modal"]')).toBe(true);
    await page.evaluate(() => { document.getElementById("enemy-panel")!.classList.remove("boss-enemy"); });
    expect((await box("#monster-portrait-wrap")).height).toBe(stage.height);
  });
}

test("a boss's frame leaves the boss clear on a desktop", async ({ page }) => {
  await meet(page, { name: "The Dread Troll King", is_boss: true });
  await expect(page.locator("#stage-frame-tall")).toHaveAttribute("src", "frame_dread.png");
  await page.waitForTimeout(700); // the frame closes in on arrival
  expect(await coveredShare(page, "#stage-frame-tall")).toBeLessThan(0.05);
});

for (const elite of [false, true]) {
  test(`${elite ? "an elite" : "an ordinary enemy"} has no frame`, async ({ page }) => {
    await meet(page, { name: `${elite ? "Elite " : ""}Vile Troll`, is_boss: false, is_elite: elite });
    await expect(page.locator("#enemy-name")).toContainText("Vile Troll");
    await expect(page.locator("#stage-frame-tall")).toBeHidden();
    await expect(page.locator("#stage-frame-wide")).toBeHidden();
  });
}
