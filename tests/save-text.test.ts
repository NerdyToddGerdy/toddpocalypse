import { describe, expect, it } from "vitest";
import { GameState, type GameStateDict } from "../src/engine.js";
import { cleanSave, esc } from "../src/save-text.js";

const save = (): GameStateDict => JSON.parse(new GameState("Hero", "mage").saveJson());
const TAG = `"><img src=x>`;

describe("esc", () => {
  it("escapes everything that could leave an element or a quoted attribute", () => {
    expect(esc(`<a> & "b" 'c'`)).toBe("&lt;a&gt; &amp; &quot;b&quot; &#39;c&#39;");
  });
});

describe("cleanSave", () => {
  it("leaves the game's own saves unchanged", () => {
    const g = new GameState("Hero", "mage");
    for (let i = 0; i < 3000; i++) { g.click(); g.equipAll(); }
    const d = JSON.parse(g.saveJson()) as GameStateDict;
    expect(cleanSave(d)).toEqual(d);
  });

  it("takes markup out of ids, keys and text standing in for numbers", () => {
    const d = save();
    d.enemy.name = `Rat${TAG}`;
    d.lifetime_enemy_kills = { [`foul${TAG}`]: 3 };
    d.lifetime_kills = TAG as unknown as number;
    d.party[0].level = TAG as unknown as number;
    expect(JSON.stringify(cleanSave(d))).not.toMatch(/[<>]/);
  });

  it("keeps names and the log as written, with upgrades still under the hero's name", () => {
    const d = save();
    const name = `<3 "Tom" & O'Neil`;
    d.upgrades = { [name]: d.upgrades.Hero };
    d.upgrades[name].hp.level = 4;
    d.party[0].name = name;
    d.log = [`${name} arrives.`];
    d.retired_heroes = [{ name, characterClass: `mage${TAG}` } as never];
    const g = GameState.fromDict(d);
    expect(g.party.team[0].name).toBe(name);
    expect(g.upgrades[name].hp).toBe(4);
    expect(g.log).toEqual([`${name} arrives.`]);
    expect(g.retiredHeroes[0]).toMatchObject({ name, characterClass: "mageimg src=x" });
  });
});
