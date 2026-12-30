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

for (const [name, height] of [["a tall phone", 844], ["a short phone", 553]] as const) {
  test(`${name} gets the full-width frame`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height });
    await start(page);
    await expect(page.locator("#stage-frame-wide")).toBeVisible();
    expect((await page.locator("#stage-frame-wide").boundingBox())!.width).toBe(375);
  });
}
