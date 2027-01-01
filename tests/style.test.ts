import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import indexHtml from "../public/index.html?raw";
import { existsSync } from "node:fs";

// Read from disk, not `?raw` — see the note in fonts.test.ts.
const styleCss = readFileSync(
  fileURLToPath(new URL("../public/style.css", import.meta.url)),
  "utf8",
);

const TOKENS_PATH = fileURLToPath(new URL("../src/ui/theme/tokens.css", import.meta.url));
const tokensCss = existsSync(TOKENS_PATH) ? readFileSync(TOKENS_PATH, "utf8") : "";
const tokensRoot = tokensCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";

/** First top-level block for an exact selector, e.g. `#attack-btn`. */
function block(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = styleCss.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
  expect(m, `no block for ${selector}`).not.toBeNull();
  return m![1];
}

function prop(body: string, name: string): string {
  const m = body.match(new RegExp(`(?:^|[;\\s])${name}\\s*:\\s*([^;]+);`));
  expect(m, `no ${name}`).not.toBeNull();
  return m![1].trim();
}

function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every theme: the §3 default (torchlight) from tokens.css, plus the seven opt-in overrides. */
const THEMES: [string, string][] = [
  ["torchlight (tokens.css)", tokensRoot],
  ...[...styleCss.matchAll(/\n\[data-theme="([a-z-]+)"\]\s*\{([^}]*)\}/g)].map(
    (m): [string, string] => [m[1], m[2]],
  ),
];

describe("muted text legibility (#65)", () => {
  it("finds all nine themes", () => {
    expect(THEMES.length).toBe(9);
  });

  // --parchment-dim carries every label, cost and inactive tab. Torchlight's was ~2.2:1
  // until v2.38.0; five other themes were below 3.2:1 until #65.
  for (const [name, body] of THEMES) {
    describe(name, () => {
      for (const surface of ["--bg-1", "--bg-2"]) {
        it(`clears WCAG AA against ${surface}`, () => {
          expect(contrast(prop(body, "--parchment-dim"), prop(body, surface))).toBeGreaterThanOrEqual(4.5);
        });
      }

      // Quieter = closer to the surface than primary text, on a dark ground or on paper.
      it("stays quieter than primary text", () => {
        const surface = prop(body, "--bg-1");
        expect(contrast(prop(body, "--parchment-dim"), surface)).toBeLessThan(contrast(prop(body, "--parchment"), surface));
      });
    });
  }
});

describe("reduced motion (#67)", () => {
  const m = styleCss.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/);

  it("has a prefers-reduced-motion block", () => {
    expect(m).not.toBeNull();
  });

  it("stops every animation looping and collapses transitions", () => {
    const body = m![1];
    expect(body).toMatch(/\*,\s*\*::before,\s*\*::after/);
    expect(body).toMatch(/animation-iteration-count:\s*1\s*!important/);
    expect(body).toMatch(/animation-duration:\s*0\.01ms\s*!important/);
    expect(body).toMatch(/transition-duration:\s*0\.01ms\s*!important/);
  });
});

describe("theme leaks (#66)", () => {
  /** The stylesheet with every theme token block removed. */
  const outsideThemes = styleCss
    .replace(/\n:root\s*\{[^}]*\}/, "")
    .replace(/\n\[data-theme="[a-z-]+"\]\s*\{[^}]*\}/g, "");

  it.each([
    ["#92620e", "Torchlight brown on the Return to Town button"],
    ["#f87171", "fixed light-red highlight on HP bars"],
    ["#ef4444", "fixed red on the low-HP mini bar"],
    ["rgba(8, 6, 18", "blue-black tooltip background"],
  ])("no %s (%s)", (literal) => {
    expect(styleCss).not.toContain(literal);
  });

  // Purple is the artifact / greater-rune / elite signal — constant across
  // themes like the quality tiers, but declared once rather than scattered.
  it.each(["#7c3aed", "#8b5cf6", "#a78bfa", "139, ?92, ?246", "124, ?58, ?237"])(
    "the arcane purple %s is only declared as a token, never inlined",
    (literal) => {
      const uses = outsideThemes.match(new RegExp(literal, "gi")) ?? [];
      const fallbacks = outsideThemes.match(new RegExp(`var\\(--secondary, ${literal}\\)`, "gi")) ?? [];
      expect(uses.length - fallbacks.length).toBe(0);
    },
  );

  it("declares the arcane tokens", () => {
    const root = tokensRoot;
    expect(prop(root, "--arcane")).toBe("#8b5cf6");
    expect(prop(root, "--arcane-deep")).toBe("#7c3aed");
    expect(prop(root, "--arcane-soft")).toBe("#a78bfa");
  });
});

describe("disabled controls (#72)", () => {
  /** Every rule with a `:disabled` selector, one entry per selector. */
  const disabled = [...styleCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) =>
    m[1]
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split(",")
      .map((sel) => sel.trim())
      .filter((sel) => sel.includes(":disabled") && !sel.includes(":not(:disabled)"))
      .map((sel) => [sel, m[2]]),
  );

  it("finds the disabled rules", () => {
    expect(new Set(disabled.map(([sel]) => sel)).size).toBeGreaterThan(10);
  });

  // Fading a label to 30% drops it to ~1.5:1 — and the label is what tells the
  // player the unlock level or the price.
  it.each(disabled)("%s keeps its label legible", (_sel, body) => {
    const op = body.match(/opacity:\s*([\d.]+)/);
    if (op) expect(parseFloat(op[1])).toBeGreaterThanOrEqual(1);
    expect(body).not.toMatch(/background:\s*var\(--gold\)/);
  });

  it("marks an unaffordable upgrade price as short of gold", () => {
    const rules = disabled.filter(([sel]) => sel === ".upgrade-btn:disabled").map(([, body]) => body);
    expect(rules.some((body) => /color:[^;]*var\(--danger\)/.test(body))).toBe(true);
  });
});

describe("primary actions", () => {
  // The purple-indigo gradient was off-palette in every theme; §3 reserves gold
  // and flame for anything interactive.
  for (const sel of ["#attack-btn", "#start-btn"]) {
    it(`${sel} draws its colour from the theme, not a hardcoded purple`, () => {
      const body = block(sel);
      expect(body).not.toMatch(/#7c3aed|#4f46e5|124,\s*58,\s*237/);
      expect(prop(body, "background")).toContain("var(--torch-mid)");
    });
  }

  it("#start-btn speaks in the display face", () => {
    expect(prop(block("#start-btn"), "font-family")).toContain("var(--font-display)");
  });
});

describe("controls", () => {
  it("buttons and inputs inherit the page face instead of the system sans", () => {
    expect(styleCss).toMatch(/button,\s*input,\s*select,\s*textarea\s*\{\s*font-family:\s*inherit;/);
  });

  // §3: "Focus ring — always visible, never removed".
  it("draws the §3 focus ring on keyboard focus", () => {
    expect(prop(block(":focus-visible"), "outline")).toContain("var(--focus)");
    expect(tokensCss).toMatch(/--focus:\s*#f2c265;/);
  });
});

/** Every declaration body for an exact selector, wherever it appears (grouped or in @media). */
/** Split a selector list on its top-level commas — not those inside :where(…) or :not(…). */
function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === "(") depth++;
    else if (list[i] === ")") depth--;
    else if (list[i] === "," && depth === 0) { out.push(list.slice(start, i)); start = i + 1; }
  }
  out.push(list.slice(start));
  return out.map((s) => s.replace(/\s+/g, " ").trim());
}

function bodiesFor(selector: string): string[] {
  return [...styleCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => splitSelectors(m[1].replace(/\/\*[\s\S]*?\*\//g, "")).includes(selector))
    .map((m) => m[2]);
}

describe("active states (#69)", () => {
  // Navigation switches the view: underline in --torch-mid, label in --parchment, no fill.
  const NAV = [
    ".stab-btn.active", ".loot-stab.active", ".combat-stab.active",
    ".lcol-stab.active", ".ptab-btn.active", ".profile-tab-btn.active",
  ];
  // A choice picks a value: --torch-mid outline over a faint --torch-mid wash.
  const CHOICE = [
    ".class-btn.selected", ".feats-filter-btn.active", ".theme-btn.active",
    ".title-chip.active", ".profile-pick-btn.active",
  ];

  it.each(NAV)("%s is an accent underline with primary text", (sel) => {
    const all = bodiesFor(sel).join(";");
    expect(all, sel).not.toBe("");
    expect(all).not.toContain("--secondary");
    expect(all).toMatch(/color:\s*var\(--parchment\)/);
    expect(all).toMatch(/border-(bottom|top)-color:\s*var\(--torch-mid\)/);
    expect(all).not.toMatch(/background(-color)?:\s*(?!none|transparent)/);
  });

  it.each(CHOICE)("%s is an accent outline with a faint wash", (sel) => {
    const all = bodiesFor(sel).join(";");
    expect(all, sel).not.toBe("");
    expect(all).not.toContain("--secondary");
    expect(all).toMatch(/border-color:\s*var\(--torch-mid\)/);
    expect(all).toMatch(/background:\s*color-mix\(in srgb, var\(--torch-mid\) \d+%, transparent\)/);
    expect(all).toMatch(/color:\s*var\(--parchment\)/);
  });
});

describe("wordmark (#55)", () => {
  it("styles the series prefix small, uppercase and letter-spaced", () => {
    const body = bodiesFor(".wordmark small").join(";");
    expect(body).toMatch(/text-transform:\s*uppercase/);
    expect(body).toMatch(/letter-spacing:/);
    expect(body).toMatch(/font-size:\s*0?\.\d+em/);
  });
});

describe("panel chrome (#71)", () => {
  // One heading style for every panel title — Feats used to be a large display
  // heading beside small tracked ones.
  it("every panel title shares a single rule", () => {
    const panels = ["#party-panel", "#upgrades-panel", "#loot-panel", "#feats-panel", "#prestige-panel", "#guild-hall-panel", "#log-panel"];
    const shared = [...styleCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) =>
      panels.every((p) => m[1].replace(/\/\*[\s\S]*?\*\//g, "").split(",").map((s) => s.trim()).includes(`${p} h2`)),
    );
    expect(shared, "no rule covers all panel titles").toBeDefined();
    expect(shared![2]).toMatch(/text-transform:\s*uppercase/);
  });

  it("a group inside a panel is a heading and whitespace, not another box", () => {
    expect(prop(block(".upgrade-card"), "border")).toBe("none");
    expect(prop(block(".upgrade-card"), "background")).toBe("none");
  });

  it.each([".loot-item", ".feat-card", ".char-card"])("%s sits on a hairline, not a full gold rule", (sel) => {
    expect(prop(block(sel), "border")).toMatch(/color-mix\(in srgb, var\(--gold\) \d+%, transparent\)/);
  });

  it("the sidebar carries the panel frame; its sections do not repeat it", () => {
    expect(bodiesFor("[data-theme] #sidebar > section").join(";")).toMatch(/outline:\s*none/);
    expect(bodiesFor("[data-theme] #sidebar").join(";")).toMatch(/outline:\s*1px solid var\(--gold\)/);
  });

  // A tab bar with one tab in it is a label pretending to be navigation.
  it.each(["#loot-subtab-nav", "#party-panel-tabs"])("%s hides itself until it has two tabs", (sel) => {
    const rule = [...styleCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
      (m) => m[1].includes(`${sel}:not(:has(`) && /display:\s*none/.test(m[2]),
    );
    expect(rule).toBeDefined();
  });
});

describe("desktop layout (#73)", () => {
  it("a lone hero spans the panel with the paperdoll beside the stats", () => {
    expect(bodiesFor(".char-card:only-child").join(";")).toMatch(/grid-column:\s*1 \/ -1/);
    expect(styleCss).toMatch(/\.char-card:only-child \.gear-pdoll-grid\s*\{[^}]*grid-column:\s*4/);
  });

  it("the sticky sidebar clears the sticky header", () => {
    const body = block("#sidebar");
    expect(prop(body, "top")).toContain("var(--header-h");
    expect(prop(body, "max-height")).toContain("var(--header-h");
  });

  it("gold reads left-aligned like every other stat", () => {
    expect(prop(block("#stat-gold"), "text-align")).toBe("left");
  });
});

const mainTs = readFileSync(fileURLToPath(new URL("../src/main.ts", import.meta.url)), "utf8");

describe("breakpoints (mobile/tablet audit)", () => {
  // The desktop grid fits from 1024px; at 1281px it locked every tablet and
  // 1280px laptop into the phone layout.
  it("desktop starts at 1024px, the phone layout ends at 1023px", () => {
    expect(styleCss).not.toMatch(/128[01]px/);
    expect(styleCss).toMatch(/@media \(min-width: 1024px\)/);
    expect(styleCss).toMatch(/@media \(max-width: 1023px\)/);
  });

  it("main.ts agrees with the stylesheet", () => {
    expect(mainTs).not.toMatch(/max-width: 1280px/);
    expect(mainTs).toMatch(/matchMedia\("\(max-width: 1023px\)"\)/);
  });
});

describe("bottom chrome", () => {
  it("is sized by variables instead of hard-coded offsets", () => {
    expect(styleCss).not.toMatch(/calc\(96px/);
    expect(bodiesFor("#mobile-tabs").join(";")).toMatch(/height:\s*var\(--tabbar-h\)/);
    expect(styleCss).toMatch(/padding-bottom:\s*calc\(var\(--tabbar-h\) \+ var\(--dock-raise\) \+ 12px\)/);
  });
});

describe("landscape phones (#1)", () => {
  const m = styleCss.match(/@media \(max-width: 1023px\) and \(max-height: 500px\)\s*\{([\s\S]*?)\n\}/);

  it("has a short-screen block", () => {
    expect(m).not.toBeNull();
  });

  // Header + enemy panel + HP bar + tabs filled all 390px; nothing else could show.
  it("lets the header scroll away and shrinks the fixed chrome", () => {
    const body = m![1];
    expect(body).toMatch(/header\s*\{[^}]*position:\s*static/);
    expect(body).toMatch(/body\s*\{[^}]*overflow:\s*visible/);
    expect(body).toMatch(/--tabbar-h:\s*\d+px/);
    expect(body).toMatch(/--dock-raise:\s*\d+px/);
    expect(body).toMatch(/#monster-portrait-wrap\s*\{[^}]*display:\s*none/);
  });
});

describe("phone header (#3)", () => {
  it("keeps the locked Return to Town / Venture buttons to one line", () => {
    const m = styleCss.match(/@media \(max-width: 600px\)\s*\{([\s\S]*?)\n\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/#action-btns button\s*\{[^}]*white-space:\s*nowrap/);
    expect(m![1]).toMatch(/text-overflow:\s*ellipsis/);
  });
});

describe("touch targets (#5)", () => {
  const m = styleCss.match(/@media \(pointer: coarse\)\s*\{([\s\S]*?)\n\}/);

  it("enlarges small controls on touch screens", () => {
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/#party-gear-toggle\s*\{[^}]*min-width:\s*40px[^}]*min-height:\s*40px/);
    expect(m![1]).toMatch(/#action-btns button\s*\{[^}]*min-height:\s*36px/);
  });
});

describe("tab bar (#6)", () => {
  // Prestige and Guild used to flash in the bar during character creation, then
  // vanish. Since the dock revamp they start as locked rings instead.
  it.each(["prestige", "guild"])("the %s tab starts locked until unlocked", (tab) => {
    expect(indexHtml).toMatch(new RegExp(`<button class="mobile-tab-btn locked" data-tab="${tab}" disabled`));
  });
});

describe("paperdoll width", () => {
  it("never spreads wider than a body's width of slots", () => {
    expect(bodiesFor(".gear-pdoll-grid").join(";")).toMatch(/max-width:\s*\d+px/);
  });
});

describe("narrow desktop, 1024–1279px", () => {
  const m = styleCss.match(/@media \(min-width: 1024px\) and \(max-width: 1279px\)\s*\{([\s\S]*?)\n\}/);

  // Moving the breakpoint down put a 1229px-wide header on 1024px screens.
  it("wraps the stats onto their own header row", () => {
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/header\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(m![1]).toMatch(/#stats-bar\s*\{[^}]*width:\s*100%/);
  });

  it("only puts a lone hero's paperdoll beside the stats when there's room", () => {
    expect(styleCss).toMatch(/@media \(min-width: 1200px\)\s*\{\s*\.char-card:only-child \{/);
  });
});

describe("phone action labels (#3)", () => {
  // Ellipsis alone cut "Return to Town (need lv20)" to "Return to Town (…" —
  // dropping the unlock level, the one part worth reading.
  it("wraps the droppable verb so phones can omit it", () => {
    const labels = mainTs.match(/★ <span class="act-verb">Return to <\/span>Town/g) ?? [];
    expect(labels.length).toBe(2);
  });

  it("hides that verb on phones", () => {
    const m = styleCss.match(/@media \(max-width: 600px\)\s*\{([\s\S]*?)\n\}/);
    expect(m![1]).toMatch(/\.act-verb\s*\{\s*display:\s*none/);
  });
});

describe("equipment paperdoll", () => {
  // Three rows instead of five in every layout — the stacked mobile/tablet card
  // was ~140px taller than it needed to be.
  it("is 3×3 by default, not only for a lone hero on wide desktop", () => {
    const base = bodiesFor(".gear-pdoll-grid").join(";");
    expect(base).toMatch(/grid-template-areas:\s*"main_hand helmet off_hand"\s*"ring1\s+chest\s+ring2"\s*"gloves\s+legs\s+shoes"/);
  });

  it("is declared once", () => {
    expect(styleCss.match(/"main_hand helmet off_hand"/g)).toHaveLength(1);
  });
});

describe("phone type size", () => {
  // Measured on a 412px Galaxy Note 20 viewport: almost everything rendered
  // at 8–13px. Raising the root on the phone layout scales every rem together.
  const PHONE_ROOT_PX = 16 * 1.15;
  const m = styleCss.match(/\/\* ── Phone type scale[\s\S]*?@media \(max-width: 1023px\)\s*\{([\s\S]*?)\n\}/);

  it("scales the root on the phone/tablet layout", () => {
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/html\s*\{\s*font-size:\s*115%;\s*\}/);
  });

  // The labels that would still render under 11px after the root scale.
  it.each([
    ".depth-tick-label", ".gear-pdoll-label", ".gear-pdoll-count", ".ug-btn-meta",
    ".mobile-tab-btn .tab-label", "#enemy-hp-text",
  ])("%s has a floor of 11px", (sel) => {
    const rule = [...m![1].matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((r) =>
      r[1].split(",").map((s) => s.trim()).includes(sel));
    expect(rule, sel).toBeDefined();
    const rem = parseFloat(rule![2].match(/font-size:\s*([\d.]+)rem/)![1]);
    expect(rem * PHONE_ROOT_PX).toBeGreaterThanOrEqual(11);
  });

  it("keeps the GerdQuest prefix legible", () => {
    const em = parseFloat(m![1].match(/\.wordmark small\s*\{\s*font-size:\s*([\d.]+)em/)![1]);
    // header h1 is 1.1rem on phones
    expect(em * 1.1 * PHONE_ROOT_PX).toBeGreaterThanOrEqual(11);
  });

  it("lets players pinch-zoom", () => {
    const meta = indexHtml.match(/<meta name="viewport" content="([^"]+)"/)![1];
    expect(meta).not.toMatch(/user-scalable\s*=\s*no|maximum-scale/);
  });
});

describe("narrowest phones", () => {
  // At 360px the scaled-up header buttons truncated the unlock level again.
  it("steps the header buttons down a size below 380px", () => {
    const m = styleCss.match(/@media \(max-width: 380px\)\s*\{([\s\S]*?)\n\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/#action-btns button\s*\{[^}]*font-size:\s*0\.6\d?rem/);
  });
});

describe("enemy panel band", () => {
  // Ordinary enemies showed an empty band between the HP bar and the floor
  // pips: a hidden enrage bar holding its row (deliberately, since v2.25.1, so
  // the panel never resizes) plus a monsters-left line that is always empty.
  const floorProgress = indexHtml.match(/<div id="floor-progress">([\s\S]*?)\n {10}<\/div>/)![1];

  it("puts the enrage bar in the floor-pip row instead of a row of its own", () => {
    expect(floorProgress).toContain('id="enemy-enrage-bar-wrap"');
    expect(floorProgress).toContain('id="floor-pip-row"');
  });

  it("keeps the row a constant height, so the panel still never resizes", () => {
    const body = bodiesFor("#floor-progress").join(";");
    expect(body).toMatch(/flex-direction:\s*row/);
    expect(body).toMatch(/min-height:\s*\d+px/);
    expect(bodiesFor("#enemy-enrage-bar-wrap").join(";")).not.toMatch(/visibility:\s*hidden/);
  });

  it("drops the monsters-left line that was always empty", () => {
    expect(indexHtml).not.toContain("monsters-left-text");
    expect(mainTs).not.toContain("monsters-left-text");
    expect(styleCss).not.toContain("monsters-left-text");
  });

  it("collapses skill rows until there is a skill in them", () => {
    expect(styleCss).toMatch(/#skill-row:not\(:has\(> :not\(\[hidden\]\)\)\)/);
    expect(styleCss).toMatch(/#companion-skills:empty/);
  });
});

describe("§3 motifs (#56)", () => {
  // Ported from Realm of Depths' global.css `.screen-sheet`, scoped to the hero
  // card — this title's character sheet — and to the house (torchlight) look.
  const SHEET = ':where(:root:not([data-theme]), [data-theme="torchlight"]) .char-card';
  const sheet = bodiesFor(SHEET).join(";");

  it("the hero card is a parchment sheet with ruled lines", () => {
    expect(sheet).toMatch(/background-color:\s*var\(--parchment-2\)/);
    expect(sheet).toMatch(/repeating-linear-gradient\(\s*to bottom,\s*transparent,\s*transparent 27px,\s*rgba\(42, 32, 22, 0\.06\) 28px\s*\)/);
  });

  it("sits on two rotated copies of itself", () => {
    const before = bodiesFor(`${SHEET}::before`).join(";");
    const after = bodiesFor(`${SHEET}::after`).join(";");
    expect(before).toMatch(/rotate\(-0\.55deg\)/);
    expect(after).toMatch(/rotate\(0\.45deg\)/);
    expect(bodiesFor(`${SHEET}::before`).concat(bodiesFor(`${SHEET}::after`)).join(";")).toMatch(/pointer-events:\s*none/);
  });

  // Inside the sheet the tokens flip to ink-on-paper, so every rule written for
  // a dark ground reads correctly without being rewritten.
  it.each([
    ["--parchment", 7],
    ["--parchment-dim", 4.5],
    ["--torch-mid", 4.5],
  ])("remaps %s to something legible on paper (≥ %s:1)", (token, min) => {
    const value = sheet.match(new RegExp(`${token}:\\s*(#[0-9a-f]{6})`, "i"))?.[1]
      ?? ({ "var(--ink)": "#2a2016", "var(--ink-soft)": "#5a4b38" } as Record<string, string>)[
        sheet.match(new RegExp(`${token}:\\s*(var\\(--[a-z-]+\\))`))?.[1] ?? ""];
    expect(value, token).toBeDefined();
    expect(contrast(value!, "#ddcca2")).toBeGreaterThanOrEqual(min);
  });

  it("puts the hero's class and level as an eyebrow above the name", () => {
    expect(mainTs.indexOf('<div class="char-class">')).toBeLessThan(mainTs.indexOf('<div class="char-name"'));
    const eyebrow = bodiesFor(".char-class").join(";");
    expect(eyebrow).toMatch(/font-family:\s*var\(--font-mono\)/);
    expect(eyebrow).toMatch(/text-transform:\s*uppercase/);
  });

  it("does the same for the enemy's level on desktop", () => {
    expect(indexHtml.indexOf('id="enemy-level"')).toBeLessThan(indexHtml.indexOf('id="enemy-name"'));
    const m = styleCss.match(/\/\* ── Eyebrow \+ title[\s\S]*?@media \(min-width: 1024px\)\s*\{([\s\S]*?)\n\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/#enemy-level\s*\{[^}]*font-family:\s*var\(--font-mono\)/);
  });
});

describe("§3 motifs — legibility (#56)", () => {
  // The eyebrows first used --gold, which several themes set to a dark border tone.
  it("eyebrows use --parchment-dim, legible in every theme", () => {
    expect(bodiesFor(".char-class").join(";")).toMatch(/color:\s*var\(--parchment-dim\)/);
    const m = styleCss.match(/\/\* ── Eyebrow \+ title[\s\S]*?@media \(min-width: 1024px\)\s*\{([\s\S]*?)\n\}/);
    expect(m![1]).toMatch(/#enemy-level\s*\{[^}]*color:\s*var\(--parchment-dim\)/);
  });

  it("slot labels follow the token, so they turn to ink on the sheet", () => {
    expect(bodiesFor(".gear-pdoll-label").join(";")).toMatch(/color:\s*var\(--parchment-dim\)/);
  });

  it("empty slots on the sheet are drawn, not faded out", () => {
    const body = bodiesFor(':where(:root:not([data-theme]), [data-theme="torchlight"], [data-theme="ledger"]) .gear-pdoll-slot.empty').join(";");
    expect(body).toMatch(/opacity:\s*1/);
  });
});

describe("Ledger theme", () => {
  // Realm of Depths' look: parchment sheets on a dark table, ink text.
  const ledger = THEMES.find(([n]) => n === "ledger")?.[1] ?? "";
  const tok = (name: string) => prop(ledger, name);

  it("lays paper on a dark table — the page itself stays dark (§3 committed dark)", () => {
    expect(tok("--bg-0")).toBe("#0a0807");
    expect(luminance(tok("--bg-1"))).toBeGreaterThan(0.5);
    expect(contrast(tok("--parchment"), tok("--bg-1"))).toBeGreaterThanOrEqual(7);
  });

  it.each(["--torch-mid", "--secondary", "--danger"])("%s reads as text on paper", (name) => {
    expect(contrast(tok(name), tok("--bg-1"))).toBeGreaterThanOrEqual(4.5);
  });

  // §3's #f2c265 is ~1.3:1 on parchment: the ring would vanish. Visible beats verbatim.
  it("keeps the focus ring visible on paper", () => {
    expect(contrast(tok("--focus"), tok("--bg-1"))).toBeGreaterThanOrEqual(3);
  });

  it.each(["broken", "worn", "crude", "poor", "common", "fine", "superior", "rare", "epic",
    "legendary", "mythic", "ancient", "celestial", "void", "divine"])(
    "quality %s is legible on paper", (q) => {
      expect(contrast(tok(`--q-${q}`), tok("--bg-1"))).toBeGreaterThanOrEqual(4.5);
    });

  it("primary actions are ink plates, as on the sister title", () => {
    for (const sel of ['[data-theme="ledger"] #attack-btn:not(:disabled)', '[data-theme="ledger"] #start-btn']) {
      expect(bodiesFor(sel).join(";"), sel).toMatch(/background:\s*var\(--ink\)/);
    }
  });

  it("the paper slot treatment covers it too", () => {
    expect(bodiesFor(':where(:root:not([data-theme]), [data-theme="torchlight"], [data-theme="ledger"]) .gear-pdoll-slot.empty').join(";")).toMatch(/opacity:\s*1/);
  });
});

describe("Ledger — colours written for a dark ground get paper versions", () => {
  // Each of these was a light hardcoded colour (or a light token mix) that
  // printed at ~2:1 on parchment in the first Ledger screenshots.
  it.each([
    '[data-theme="ledger"] .ind-up',
    '[data-theme="ledger"] .tt-stat-val.tt-dps',
    '[data-theme="ledger"] .tt-stat-val.tt-crit',
    '[data-theme="ledger"] #enemy-panel #enemy-name',
    '[data-theme="ledger"] #enemy-panel.elite-enemy #enemy-name',
    '[data-theme="ledger"] .feat-tier--bronze',
    '[data-theme="ledger"] .feat-tier--silver',
  ])("%s is overridden", (sel) => {
    expect(bodiesFor(sel).join(";"), sel).toMatch(/(color|--medal-hue):/);
  });

  it("white bar labels get an ink halo so they read over the empty track", () => {
    expect(bodiesFor('[data-theme="ledger"] #enemy-hp-text').join(";")).toMatch(/text-shadow:[^;]*var\(--ink\)/);
  });
});

describe("late-game screens (audit with a floor-44 save)", () => {
  // Five sidebar tabs in 280px overlapped in uppercase tracking.
  it("sidebar tabs set in sentence case and allowed to shrink", () => {
    const body = bodiesFor(".stab-btn").join(";");
    expect(body).not.toMatch(/text-transform:\s*uppercase/);
    expect(body).toMatch(/min-width:\s*0/);
  });

  // "Locked (need Hall 1)" squeezed its description to one word per line.
  it("renown and guild buy buttons wrap instead of starving the description", () => {
    const body = bodiesFor(".prestige-buy-btn").join(";");
    expect(body).toMatch(/white-space:\s*normal/);
    expect(body).toMatch(/max-width:\s*\d+%/);
  });

  it("long panel titles wrap rather than being clipped", () => {
    expect(bodiesFor("[data-theme] #prestige-panel h2").join(";")).toMatch(/white-space:\s*normal/);
  });

  it("rune paperdoll labels follow the theme", () => {
    expect(bodiesFor(".pdoll-slot-label").join(";")).toMatch(/color:\s*var\(--parchment-dim\)/);
  });

  it.each([
    '[data-theme="ledger"] #stat-party-gold-bonus',
    '[data-theme="ledger"] :is(.prune-char-block, .artifact-char-block)',
  ])("Ledger reprints %s for paper", (sel) => {
    expect(bodiesFor(sel).join(";"), sel).not.toBe("");
  });
});

describe("prices are counted numbers (§3)", () => {
  it("price buttons use the mono face", () => {
    expect(bodiesFor(".guild-buy-btn").join(";")).toMatch(/font-family:\s*var\(--font-mono\)/);
    expect(bodiesFor(".upgrade-btn").join(";")).toMatch(/font-family:\s*var\(--font-mono\)/);
  });
});

describe("condensed party view", () => {
  const mainTs2 = mainTs;

  it("hides the rune row until the Rune Forge is built", () => {
    expect(bodiesFor("#party-panel.runes-locked .char-rune-row").join(";")).toMatch(/display:\s*none/);
    expect(mainTs2).toMatch(/classList\.toggle\("runes-locked", \(state\.guild_upgrades\["rune_forge"\] \?\? 0\) < 1\)/);
  });

  it("shows the gear boxes only while the paperdoll is hidden", () => {
    expect(bodiesFor("#party-panel:not(.gear-hidden) .char-gear-row").join(";")).toMatch(/display:\s*none/);
  });

  it("places the gear boxes right above the rune row", () => {
    expect(mainTs2.indexOf('class="char-gear-row"')).toBeLessThan(mainTs2.indexOf('class="char-rune-row"'));
    expect(mainTs2.indexOf('class="char-gear-row"')).toBeGreaterThan(-1);
  });

  it("their hover popup is the paperdoll's item popup", () => {
    expect(mainTs2).toMatch(/TOOLTIP_SELECTORS = "[^"]*\.char-gear-sq\[data-item\]/);
  });

  it("each rune square sits under the gear square it belongs to", () => {
    const decl = (sel: string, prop: string) =>
      bodiesFor(sel).join(";").match(new RegExp(`(?:^|[;{\\s])${prop}:\\s*([^;]+)`))?.[1].trim();
    for (const prop of ["gap", "padding-left"]) {
      expect(decl(".char-rune-row", prop), prop).toBeDefined();
      expect(decl(".char-rune-row", prop), prop).toBe(decl(".char-gear-row", prop));
    }
    expect(bodiesFor(".tt-rune-slot").join(";")).toMatch(/width:\s*11px/);
    expect(bodiesFor(".char-gear-sq").join(";")).toMatch(/width:\s*11px/);
  });

  it("set pieces get a gold ring on top of their colour", () => {
    expect(bodiesFor(".char-gear-sq.set-piece").join(";")).toMatch(/outline:\s*2px solid var\(--gold-bright\)/);
  });
});

describe("set pieces keep their quality colour", () => {
  // A blanket `.set-piece { border-color/background !important }` used to wipe
  // the quality fill off the small gear boxes, leaving set items as bare gold rings.
  it("the blanket set-piece rule skips the gear boxes and loot squares", () => {
    expect(styleCss).not.toMatch(/\n\.set-piece\s*\{/);
    expect(styleCss).toMatch(/\.set-piece:not\(\.char-gear-sq, \.loot-sq\)\s*\{/);
  });

  it("a set gear box keeps its fill and gets a gold ring on top", () => {
    const set = bodiesFor(".char-gear-sq.set-piece").join(";");
    expect(set).toMatch(/outline:\s*2px solid var\(--gold-bright\)/);
    expect(set).not.toMatch(/(^|[;\s])border:/);
    expect(set).not.toMatch(/background/);
  });

  it("so does a set loot square", () => {
    expect(bodiesFor(".loot-sq.set-piece").join(";")).toMatch(/outline:\s*2px solid var\(--gold-bright\)/);
  });
});

describe("steady enemy panel", () => {
  it("never collapses the portrait column", () => {
    expect(styleCss).not.toMatch(/#monster-portrait-wrap:not\(\.boss-visible\)/);
  });

  it("always shows the portrait", () => {
    expect(bodiesFor("#portrait-inner").join(";")).not.toMatch(/visibility:\s*hidden/);
  });

  it("sets a portrait for every enemy, not only bosses and elites", () => {
    expect(mainTs).toMatch(/\(\$\("monster-portrait"\) as HTMLImageElement\)\.src = enemyPortraitSrc\(enemy\.name\)/);
    expect(mainTs).not.toMatch(/const wantsPortrait = enemy\.is_boss \|\| !!enemy\.is_elite/);
  });
});

describe("the enemy's picture matches its name", () => {
  it("hides the last enemy's picture until the new one has loaded", () => {
    expect(mainTs).toMatch(/classList\.toggle\("loading", !portrait\.complete\)/);
    expect(bodiesFor("#monster-portrait.loading").join(";")).toMatch(/opacity:\s*0/);
  });

  it("fetches every enemy's picture ahead of time", () => {
    expect(mainTs).toMatch(/for \(const noun of ENEMY_NOUNS\) new Image\(\)\.src = enemyPortraitSrc\(noun\)/);
  });
});

describe("steady enemy panel: rows that used to grow", () => {
  // Each enrage stack stacked a new 6px strip under the bar, growing the panel.
  it("draws enrage stacks along the bar's bottom edge, not under it", () => {
    const layers = bodiesFor("#enemy-enrage-layers").join(";");
    expect(layers).toMatch(/position:\s*absolute/);
    expect(layers).toMatch(/flex-direction:\s*row/);
    expect(bodiesFor("#floor-progress").join(";")).toMatch(/(^|[;\s])height:\s*\d+px/);
  });

  // Long boss names wrapped to a second line on phones.
  it("keeps the enemy name to one line on every size", () => {
    const name = bodiesFor("#enemy-name").join(";");
    expect(name).toMatch(/white-space:\s*nowrap/);
    expect(name).toMatch(/text-overflow:\s*ellipsis/);
    expect(styleCss).not.toMatch(/#enemy-name\s*\{[^}]*white-space:\s*normal/);
  });

  it("keeps the full name available when it's cut short", () => {
    expect(mainTs).toMatch(/\$\("enemy-name"\)\.title = enemy\.name/);
  });
});
