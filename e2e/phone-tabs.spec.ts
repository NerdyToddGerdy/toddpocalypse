import { expect, test } from "@playwright/test";

const SAVE = "toddpocalypse-save";

test.use({ hasTouch: true, isMobile: true });

for (const [size, viewport] of Object.entries({
  "360x640": { width: 360, height: 640 },
  "390x844": { width: 390, height: 844 },
  "412x915": { width: 412, height: 915 },
})) {
  test(`the fight stays a strip on every tab but Combat (${size})`, async ({ page }) => {
    page.on("pageerror", (err) => { throw err; });
    await page.route((url) => url.origin !== "http://localhost:8080", (route) => route.abort());
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.fill("#char-name-input", "Todd");
    await page.click("#start-btn");

    // A run just after Return to Town, with renown to spend and the Guild open.
    const edited = await page.evaluate((key) => {
      const d = JSON.parse(localStorage.getItem(key)!);
      Object.assign(d, { total_prestiges: 1, prestige_points: 5, dungeon_index: 1, lifetime_kills: 100 });
      d.prestige_upgrades = { ...d.prestige_upgrades, guild_hall_access: 1 };
      return JSON.stringify(d);
    }, SAVE);
    await page.addInitScript(([key, value]) => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem(key, value);
      }
    }, [SAVE, edited]);
    await page.reload();

    const portrait = page.locator("#monster-portrait-wrap");
    const sideways = () => page.evaluate(() => {
      const main = document.querySelector("main")!;
      return Math.max(main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - innerWidth);
    });

    // The Party view is the default, and gives the enemy the whole width on Combat.
    await expect(page.locator("main")).toHaveAttribute("data-hero", "party");
    expect((await portrait.boundingBox())!.width).toBeGreaterThanOrEqual(viewport.width - 1);

    for (const tab of ["upgrade", "prestige", "guild"]) {
      await page.click(`.mobile-tab-btn[data-tab="${tab}"]`);
      await expect(page.locator("body")).toHaveAttribute("data-mobile-tab", tab);
      expect((await portrait.boundingBox())!.width, `${tab}: portrait`).toBeLessThan(100);
      expect((await page.locator("#enemy-content").boundingBox())!.width, `${tab}: beside it`).toBeGreaterThan(viewport.width / 2);
      expect(await sideways(), `${tab}: sideways scroll`).toBeLessThanOrEqual(0);
    }

    await page.click('.mobile-tab-btn[data-tab="combat"]');
    expect((await portrait.boundingBox())!.width).toBeGreaterThanOrEqual(viewport.width - 1);
  });
}
