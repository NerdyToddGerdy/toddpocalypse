import type { GameStateDict } from "./engine.js";

/**
 * Save files can be shared and imported, so the text in one is a stranger's.
 *
 * Hero names and log lines are free text: they are kept as written, and escaped
 * with {@link esc} wherever they are put into HTML. Everything else in a save is
 * an id, a word from the game's own tables or a number, none of which contain
 * markup, so {@link cleanSave} takes it out as the save loads.
 */

/** Escapes text for HTML, in an element or a quoted attribute. */
export function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function stripMarkup(v: unknown): unknown {
  if (typeof v === "string") return v.replace(/[<>"]/g, "");
  if (Array.isArray(v)) return v.map(stripMarkup);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [stripMarkup(k), stripMarkup(x)]));
  }
  return v;
}

/** The list with each entry's own `name` put back. */
function withNames<T extends { name: string }>(clean: T[], raw: T[]): T[] {
  return clean.map((entry, i) => ({ ...entry, name: String(raw[i].name) }));
}

/** A copy of a parsed save with markup removed from everything but free text. */
export function cleanSave(d: GameStateDict): GameStateDict {
  const clean = stripMarkup(d) as GameStateDict;
  if (Array.isArray(d.party)) clean.party = withNames(clean.party, d.party);
  if (Array.isArray(d.retired_heroes)) clean.retired_heroes = withNames(clean.retired_heroes!, d.retired_heroes);
  if (Array.isArray(d.log)) clean.log = d.log.map(String);
  // Keyed by hero name.
  if (d.upgrades) {
    clean.upgrades = Object.fromEntries(
      Object.entries(d.upgrades).map(([name, u]) => [name, stripMarkup(u)]),
    ) as GameStateDict["upgrades"];
  }
  return clean;
}
