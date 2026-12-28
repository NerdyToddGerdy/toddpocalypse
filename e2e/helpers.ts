import type { Page } from "@playwright/test";
import { GameState, type GameStateDict } from "../src/engine";

/** A real save, one hero wearing at least one item, for tests to edit. */
export function gearedSave(): GameStateDict {
  const game = new GameState("Geared Greta", "fighter");
  for (let i = 0; i < 5000 && game.party.team[0].inventory.equippedItems().length === 0; i++) {
    game.click();
    game.equipAll();
  }
  return JSON.parse(game.saveJson()) as GameStateDict;
}

/** Opens the game with this save already in the browser. */
export async function openWithSave(page: Page, save: GameStateDict): Promise<void> {
  await page.addInitScript((raw) => {
    if (!localStorage.getItem("toddpocalypse-save")) localStorage.setItem("toddpocalypse-save", raw);
  }, JSON.stringify(save));
  await page.goto("/");
}

/** The save the browser holds now. */
export async function storedSave(page: Page): Promise<GameStateDict> {
  return JSON.parse(await page.evaluate(() => localStorage.getItem("toddpocalypse-save")!)) as GameStateDict;
}
