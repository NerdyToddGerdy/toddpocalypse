import { expect, test, type Page } from "@playwright/test";

async function open(page: Page): Promise<string[]> {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
  await page.goto("/");
  return asked;
}

for (const [name, viewport, scene] of [
  ["a computer", { width: 1280, height: 800 }, "entrance_wide.svg"],
  ["a phone", { width: 390, height: 844 }, "entrance_tall.svg"],
  ["a small phone", { width: 360, height: 640 }, "entrance_tall.svg"],
] as const) {
  test(`the start screen on ${name} shows the entrance and a portrait per class`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await expect(page.locator("#creation-overlay")).toBeVisible();
    await expect(page.locator("#creation-overlay")).toHaveCSS("background-image", new RegExp(scene));
    for (const cls of ["fighter", "rogue", "mage", "paladin", "ranger", "druid"]) {
      await expect(page.locator(`#class-picker [data-class="${cls}"] .class-portrait`))
        .toHaveCSS("background-image", new RegExp(`portrait_${cls}.png`));
    }
    expect(await page.evaluate(() => document.getElementById("creation-overlay")!.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    // Short screens scroll: both ends of the box can be reached.
    await page.locator("#creation-box h2").scrollIntoViewIfNeeded();
    await expect(page.locator("#creation-box h2")).toBeInViewport({ ratio: 0.95 });
    await page.locator("#creation-box .google-signin-btn").scrollIntoViewIfNeeded();
    await expect(page.locator("#creation-box .google-signin-btn")).toBeInViewport({ ratio: 0.95 });
    const home = page.locator("#start-home-link");
    await expect(home).toHaveText("More from Nerdy Gerdy");
    await expect(home).toHaveAttribute("href", "https://nerdygerdy.net/");
    await expect(home).not.toHaveAttribute("target");
    await home.scrollIntoViewIfNeeded();
    await home.click({ trial: true });
    expect((await home.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Nothing of the game, the phone dock included, sits on top of it.
    await page.locator("#creation-box .google-signin-btn").click({ trial: true });
  });
}

test("the chosen class is marked, and locked ones say how they unlock", async ({ page }) => {
  await open(page);
  const picker = page.locator("#class-picker");
  await picker.getByRole("button", { name: "Mage" }).click();
  await expect(picker.locator('[aria-pressed="true"]')).toHaveAttribute("data-class", "mage");
  const ranger = picker.locator('[data-class="ranger"]');
  await expect(ranger).toBeDisabled();
  expect(await ranger.evaluate((el) => getComputedStyle(el, "::after").content)).toBe('"Retire 2 times"');
});

test("a player with a save goes straight to the game and loads none of the start art", async ({ page }) => {
  await open(page);
  await page.fill("#char-name-input", "Todd");
  await page.click("#start-btn");
  const asked: string[] = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  await page.reload();
  await expect(page.locator("#enemy-name")).not.toBeEmpty();
  await expect(page.locator("#creation-overlay")).toBeHidden();
  expect(asked.filter((p) => /entrance_|portrait_/.test(p))).toEqual([]);
});
