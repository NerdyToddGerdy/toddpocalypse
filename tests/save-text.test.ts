import { describe, expect, it } from "vitest";
import { parseSave } from "../src/save-text.js";

const parse = (o: unknown) => parseSave(JSON.stringify(o)) as unknown;

describe("parseSave", () => {
  it("leaves no way to open a tag or close an attribute, at any depth", () => {
    const out = JSON.stringify(parse({ party: [{ name: '<img src=x onerror="a()">' }], log: ["a<b"] }));
    expect(out).not.toMatch(/[<>]|\\"/);
  });

  it("breaks up entities, which an attribute would decode back into markup", () => {
    expect(parse({ n: "&lt;b&#62;" })).toEqual({ n: "& lt;b& #62;" });
  });

  it("cleans keys too", () => {
    expect(Object.keys(parse({ "<b>": 1 }) as object)).toEqual(["‹b›"]);
  });

  it("leaves an ordinary save alone", () => {
    const save = { dungeon_level: 3, party: [{ name: "Todd & Søren's Blade", hp: 1.5 }], needs: null, on: true };
    expect(parse(save)).toEqual(save);
  });

  it("still throws on a corrupt save", () => {
    expect(() => parseSave("{")).toThrow();
  });
});
