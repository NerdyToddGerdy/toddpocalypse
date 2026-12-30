import type { GameStateDict } from "./engine.js";

/** Stand-ins for the characters that open a tag or close an attribute. */
const STAND_INS: Record<string, string> = { "<": "‹", ">": "›", '"': "”" };

/** Text that stays text when drawn as HTML. An entity is split too: read back from an attribute, it would decode to markup. */
function plain(text: string): string {
  return text.replace(/[<>"]/g, (c) => STAND_INS[c]).replace(/&(?=[#\w])/g, "& ");
}

function clean(value: unknown): unknown {
  if (typeof value === "string") return plain(value);
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [plain(k), clean(v)]));
  }
  return value;
}

/**
 * Parses a save, making its text safe to draw. A save can be someone else's
 * file, and names from it go into the page as HTML. Throws if it isn't JSON.
 */
export function parseSave(raw: string): GameStateDict {
  return clean(JSON.parse(raw)) as GameStateDict;
}
