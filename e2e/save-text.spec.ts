import { expect, test } from "@playwright/test";

/**
 * A save can come from someone else (Settings → Import), and its names are drawn
 * as HTML. Markup in one must show as text, never run: the page holds the
 * sign-in token.
 */
test("markup in a save's text never runs", async ({ page }) => {
  await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
  await page.goto("/");
  await page.fill("#char-name-input", "Todd");
  await page.click("#start-btn");
  await page.click("#attack-btn");
  await page.evaluate(() => {
    const key = "toddpocalypse-save";
    const save = JSON.parse(localStorage.getItem(key)!);
    save.party[0].name = 'Mallory<img src=x onerror="window.__ran = true">';
    const write = Storage.prototype.setItem;
    write.call(localStorage, key, JSON.stringify(save));
    Storage.prototype.setItem = () => {}; // the page's own saves must not replace it before the reload
  });
  await page.reload();
  await expect(page.locator("body")).toContainText("Mallory");
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __ran?: boolean }).__ran)).toBeUndefined();
});
