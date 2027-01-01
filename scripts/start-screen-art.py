#!/usr/bin/env python3
"""Draws the start screen's art into public/ (needs Pillow).

  entrance_wide.svg, entrance_tall.svg  the torchlit dungeon entrance
  portrait_<class>.png                  cut from hero_<class>.png; the druid has no
                                        hero art, so its portrait is drawn here

Run it after changing anything below: python3 scripts/start-screen-art.py
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

PUBLIC = Path(__file__).resolve().parent.parent / "public"

# Stone from unlit to torchlit, and the fire beyond the doorway from its edge in.
STONE = ["#0a0807", "#120c13", "#1b121e", "#271929", "#362234", "#4a2c36", "#653a33"]
FIRE = ["#1c0806", "#380d07", "#5e1608", "#8a240a", "#b5380c", "#d95410", "#ee7418"]


class Grid:
    """A small canvas of flat colours, written out as one SVG path per colour."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [[STONE[0]] * w for _ in range(h)]

    def set(self, x, y, colour):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = colour

    def rect(self, x, y, w, h, colour):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.set(i, j, colour)

    def paths(self):
        # Runs along each row, joined downwards where the next row repeats them.
        open_runs, done = {}, []
        for y in range(self.h + 1):
            row, x, now = self.px[y] if y < self.h else [], 0, {}
            while x < len(row):
                end = x
                while end < self.w and row[end] == row[x]:
                    end += 1
                if row[x] != STONE[0]:
                    key = (row[x], x, end - x)
                    now[key] = open_runs.pop(key, y)
                x = end
            done += [(key, top, y - top) for key, top in open_runs.items()]
            open_runs = now
        paths = {}
        for (colour, x, w), top, h in done:
            paths.setdefault(colour, []).append(f"M{x} {top}h{w}v{h}h{-w}z")
        return "".join(f'<path fill="{c}" d="{"".join(d)}"/>' for c, d in paths.items())

def entrance(w, h, spring, radius, floor, torch_dx, torch_y, banner_dx):
    """A stone arch with a fire-lit passage behind it. Returns the grid and the torch positions."""
    rng = random.Random(7)
    g = Grid(w, h)
    cx = w // 2
    torches = [(cx - torch_dx, torch_y), (cx + torch_dx, torch_y)]

    def light(x, y):
        near = max(1 - math.hypot(x - tx, y - ty) / 62 for tx, ty in torches)
        door = 1 - math.hypot((x - cx) * 0.9, y - (spring + 30)) / (radius * 2.6)
        return max(0.0, near, door * 0.8)

    # Wall: staggered blocks, each lit as one piece.
    for row, top in enumerate(range(0, h, 9)):
        left = -(row % 2) * 8 - rng.randrange(3)
        while left < w:
            width = rng.randrange(13, 20)
            level = int(light(left + width / 2, top + 4) * 5.4 + rng.random() * 0.9)
            level = max(1, min(5, level))
            g.rect(left, top, width - 1, 8, STONE[level])
            g.rect(left, top, width - 1, 1, STONE[min(6, level + 1)])
            left += width

    # The passage: bands of fire in 3px blocks, brightest low in the middle.
    def inside(x, y, r):
        return y < floor and abs(x - cx) <= r and (y >= spring or math.hypot(x - cx, y - spring) <= r)

    heat = {}
    for y in range(h):
        for x in range(w):
            if not inside(x, y, radius):
                continue
            key = (x // 3, (y + abs(x - cx) // 2) // 6)  # tongues of flame
            if key not in heat:
                heat[key] = rng.random()
            d = math.hypot((x - cx) / radius, (y - spring - 20) / (floor - spring + radius * 0.4))
            g.set(x, y, FIRE[max(0, min(6, int((1.3 - d) * 6 + heat[key] * 1.5)))])

    # Voussoirs round the arch, then the jambs below them.
    ring = 13
    for y in range(h):
        for x in range(w):
            if y >= floor or inside(x, y, radius):
                continue
            d = math.hypot(x - cx, y - spring)
            if y < spring and radius < d <= radius + ring:
                a = math.degrees(math.atan2(spring - y, x - cx))
                seam = (a + 7.5) % 15 < 110 / d
                level = 1 if seam else (5 if d < radius + 3 else 4 if d < radius + ring - 2 else 2)
                g.set(x, y, STONE[level])
            elif y >= spring and radius < abs(x - cx) <= radius + ring:
                off = abs(x - cx) - radius
                level = 1 if (y - spring) % 12 == 0 else (5 if off < 3 else 4 if off < ring - 2 else 2)
                g.set(x, y, STONE[level])

    # Keystone, cracked like the one in the hero art.
    top = spring - radius - ring - 1
    g.rect(cx - 8, top, 17, ring + 3, STONE[5])
    g.rect(cx - 8, top, 17, 1, STONE[6])
    for i, dx in enumerate([1, 1, 0, -1, -2, -1, 0, 1, 2, 2, 1, 0, 0, -1, -1, 0]):
        g.rect(cx + dx, top + i, 1, 1, STONE[0])

    # Steps and flagstones.
    g.rect(0, floor, w, h - floor, STONE[1])
    y, step = floor, 0
    while y < h:
        tall = 5 + step * 2
        half = radius + ring + step * 14
        left = cx - half
        while left < cx + half:
            width = rng.randrange(12, 22)
            level = max(1, min(5, int(5.6 - abs(left + width / 2 - cx) / 30 - step * 0.9 + rng.random())))
            wide = min(width - 1, cx + half - left)
            g.rect(left, y + 1, wide, tall - 1, STONE[level])
            g.rect(left, y + 1, wide, 1, STONE[min(6, level + 1)])
            left += width
        y += tall
        step += 1

    # Banners with the cross from the hero art.
    if banner_dx:
        for x in (cx - banner_dx, cx + banner_dx):
            y = spring - 30
            g.rect(x - 11, y - 3, 23, 2, "#4a3320")
            for j in range(62):
                half = 9 if j < 50 else 9 - (j - 50) * 3 // 4
                g.rect(x - half, y + j, half * 2 + 1, 1, "#3d0d14")
                g.rect(x - half, y + j, 1, 1, "#6b1a20")
                g.rect(x + half, y + j, 1, 1, "#6b1a20")
            g.rect(x - 1, y + 14, 3, 24, "#8a2a24")
            g.rect(x - 5, y + 20, 11, 3, "#8a2a24")

    # Torch brackets; the flames are animated, so they are drawn on top.
    for tx, ty in torches:
        g.rect(tx - 2, ty, 5, 16, "#4a3320")
        g.rect(tx - 2, ty, 1, 16, "#6b4a28")
        g.rect(tx - 4, ty - 1, 9, 3, "#b8862f")
        g.rect(tx - 4, ty + 9, 9, 2, "#6b4a28")
    return g, torches


# Flame rows from the tip down: (left, width) for the outer, middle and core colours.
FLAMES = [
    [(1, 1), (0, 2), (-1, 4), (-3, 6), (-3, 7), (-4, 9), (-4, 9), (-4, 9), (-3, 7), (-2, 5)],
    [(-2, 1), (-2, 2), (-2, 4), (-3, 6), (-4, 8), (-4, 9), (-4, 9), (-4, 9), (-3, 7), (-2, 5)],
]


def flame(shape, x, y):
    parts = []
    for colour, shrink, skip in (("#d9591a", 0, 0), ("#ff9d2e", 1, 2), ("#ffe29a", 2, 5)):
        for row, (left, width) in enumerate(shape):
            if row >= skip and width - shrink * 2 > 0:
                parts.append(f"M{x + left + shrink} {y - 11 + row}h{width - shrink * 2}v1h{shrink * 2 - width}z")
        yield f'<path fill="{colour}" d="{"".join(parts)}"/>'
        parts = []


def write_svg(name, g, torches):
    halos, flames = [], []
    for i, (x, y) in enumerate(torches):
        halos.append(f'<circle class="halo" cx="{x + 0.5}" cy="{y - 6}" r="42" fill="url(#h)"/>')
        for n, shape in enumerate(FLAMES):
            flames.append(f'<g class="f{n}">{"".join(flame(shape if i == 0 else FLAMES[n], x, y))}</g>')
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {g.w} {g.h}" '
        f'preserveAspectRatio="xMidYMin slice" shape-rendering="crispEdges">'
        "<style>.f1{opacity:0}"
        ".f0{animation:a .5s steps(1) infinite}.f1{animation:b .5s steps(1) infinite}"
        ".halo{animation:c 2.6s ease-in-out infinite alternate}"
        "@keyframes a{50%{opacity:0}}@keyframes b{50%{opacity:1}}@keyframes c{from{opacity:.75}to{opacity:1}}"
        "@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>"
        '<radialGradient id="h"><stop offset="0" stop-color="#ff9d2e" stop-opacity=".45"/>'
        '<stop offset="1" stop-color="#ff9d2e" stop-opacity="0"/></radialGradient>'
        f'<rect width="{g.w}" height="{g.h}" fill="{STONE[0]}"/>'
        f"{g.paths()}{''.join(halos)}{''.join(flames)}</svg>\n"
    )
    (PUBLIC / name).write_text(svg)


def druid():
    """The druid, antlered and holding a green-lit staff, in front of the same fire."""
    g, _ = entrance(56, 60, spring=27, radius=24, floor=50, torch_dx=40, torch_y=0, banner_dx=0)
    img = Image.new("RGB", (g.w, g.h))
    img.putdata([tuple(bytes.fromhex(c[1:])) for row in g.px for c in row])
    d = ImageDraw.Draw(img)
    ink = (10, 6, 8)
    d.polygon([(23, 26), (33, 26), (36, 33), (39, 50), (34, 50), (31, 47), (25, 50), (17, 50), (20, 33)], fill=ink)
    d.ellipse([24, 18, 32, 27], fill=ink)
    for side in (-1, 1):
        x = 28 + side * 3
        d.line([(x, 20), (x + side * 4, 15), (x + side * 5, 10)], fill=ink, width=2)
        d.line([(x + side * 4, 15), (x + side * 8, 13)], fill=ink)
        d.line([(x + side * 2, 17), (x + side * 1, 12)], fill=ink)
    d.line([(34, 33), (40, 35)], fill=ink, width=3)
    d.line([(41, 16), (41, 50)], fill=ink, width=2)
    d.ellipse([38, 11, 45, 18], fill=(45, 122, 58))
    d.rectangle([40, 13, 43, 16], fill=(134, 239, 130))
    for x, y in ((37, 10), (46, 13), (38, 20), (45, 20)):
        d.point((x, y), fill=(74, 222, 88))
    return img.resize((168, 180), Image.NEAREST)


def save_portrait(img, cls):
    img.quantize(128, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE).save(PUBLIC / f"portrait_{cls}.png", optimize=True)


# Wide is 16:10 for computers; tall is a 390×844 phone at half size, torches above the box.
write_svg("entrance_wide.svg", *entrance(320, 200, spring=82, radius=70, floor=172, torch_dx=98, torch_y=84, banner_dx=130))
write_svg("entrance_tall.svg", *entrance(195, 422, spring=102, radius=72, floor=372, torch_dx=84, torch_y=58, banner_dx=0))
for cls in ("fighter", "rogue", "mage", "paladin", "ranger"):
    art = Image.open(PUBLIC / f"hero_{cls}.png").convert("RGB")
    save_portrait(art.crop((77, 212, 357, 512)).resize((168, 180), Image.LANCZOS), cls)
save_portrait(druid(), "druid")
