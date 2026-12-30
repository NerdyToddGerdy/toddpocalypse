#!/usr/bin/env python3
"""Builds the frames that surround the enemy's stage from the border art.

  python3 scripts/scene-borders.py        (needs Pillow, numpy and scipy)

Reads art/borders/border_<name>.png and writes two frames to public/: frame_<name>.png,
the art as drawn (desktop, and beside a hero's sheet), and scene_<name>.png, widened
for the phone's full-width stage.

Stretching the art would smear its skulls and horns, so the corners and the
centrepiece keep their shape and the plain rail between them is repeated,
mirrored on every other tile so the joins line up.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
ART, PUBLIC = ROOT / "art" / "borders", ROOT / "public"
RATIO = 2.2  # width / height; the phone stage in style.css has the same number

# Shares of the art's size. corner: where the left post ends. centre: where the
# top and bottom centrepieces start (each is mirrored for the right-hand side).
# rail: how deep the top and bottom rails are.
# tiles: which side's rail to repeat, top and bottom, where one side reads better.
# horns: (left, right, bottom, rail top) for art whose centrepiece spreads over the
# corners. Its top rail is hidden, so the bottom rail is flipped to stand in.
BORDERS = {
    # Bosses, by title
    "abyssal":   dict(corner=.24, centre=(.38, .38), rail=(.27, .24)),
    "ancient":   dict(corner=.24, centre=(.36, .40), rail=(.30, .25)),
    "dread":     dict(corner=.25, centre=(.32, .38), rail=(.27, .22)),
    "eternal":   dict(corner=.24, centre=(.38, .38), rail=(.26, .23)),
    "forsaken":  dict(corner=.28, centre=(.38, .40), rail=(.28, .22), tiles=(None, "right")),
    "infernal":  dict(corner=.26, centre=(.40, .40), rail=(.30, .25), horns=(.14, .86, .33, .13)),
    "ravager":   dict(corner=.26, centre=(.36, .40), rail=(.30, .25)),
    "shadow":    dict(corner=.24, centre=(.40, .40), rail=(.28, .22), horns=(.24, .76, .27, .08)),
    "titan":     dict(corner=.26, centre=(.38, .38), rail=(.29, .24)),
    "undying":   dict(corner=.25, centre=(.32, .32), rail=(.28, .25), horns=(.18, .82, .40, .13)),
    # Ordinary enemies, by adjective ("ancient" is shared)
    "cursed":      dict(corner=.26, centre=(.40, .40), rail=(.26, .26)),
    "decrepit":    dict(corner=.26, centre=(.40, .40), rail=(.26, .26)),
    "foul":        dict(corner=.27, centre=(.42, .42), rail=(.30, .28)),
    "frightening": dict(corner=.27, centre=(.42, .42), rail=(.30, .26)),
    "hideous":     dict(corner=.27, centre=(.42, .42), rail=(.27, .24)),
    "monstrous":   dict(corner=.33, centre=(.36, .38), rail=(.24, .26)),
    "rotting":     dict(corner=.28, centre=(.42, .42), rail=(.30, .28)),
    "savage":      dict(corner=.28, centre=(.42, .42), rail=(.30, .26), tiles=("right", "left")),
    "shadowy":     dict(corner=.26, centre=(.38, .42), rail=(.28, .25)),
    "terrible":    dict(corner=.28, centre=(.42, .42), rail=(.27, .23)),
    "twisted":     dict(corner=.28, centre=(.42, .42), rail=(.30, .26)),
    "venomous":    dict(corner=.28, centre=(.31, .38), rail=(.24, .25)),
    "vile":        dict(corner=.27, centre=(.42, .42), rail=(.34, .27)),
    "wretched":    dict(corner=.28, centre=(.42, .42), rail=(.30, .25), tiles=("left", "right")),
}


def clean(art: Image.Image) -> Image.Image:
    """Clears what's left of the art's white backing: a fringe round the opening, and stray specks."""
    a = np.array(art)
    rgb, alpha = a[..., :3].astype(int), a[..., 3]
    white = (rgb.min(-1) > 130) & (rgb.max(-1) - rgb.min(-1) < 40)
    h, w = alpha.shape
    for _ in range(4):
        holes, _ = ndimage.label(alpha < 40)
        opening = holes == holes[h // 2, w // 2]
        edge = ndimage.binary_dilation(opening, np.ones((3, 3)))
        alpha[white & edge] = 0
    labels, _ = ndimage.label(alpha > 40, np.ones((3, 3)))
    sizes = np.bincount(labels.ravel())
    alpha[sizes[labels] < 60] = 0
    alpha[alpha <= 40] = 0
    return Image.fromarray(a)


def widen(art: Image.Image, corner: float, centre, rail, tiles=(None, None), horns=None) -> Image.Image:
    w, h = art.size
    px, py = (lambda f: round(f * w)), (lambda f: round(f * h))
    crest = None
    if horns:
        left, right, bottom, top = horns
        crest = art.crop((px(left), 0, px(right), py(bottom)))
        foot = ImageOps.flip(art.crop((0, h - py(.36), w, h)))
        body = Image.new("RGBA", art.size)
        body.paste(art.crop((0, py(top) + foot.height, w, h)), (0, py(top) + foot.height))
        body.paste(foot, (0, py(top)))
        rail = (top + rail[1], rail[1])
        art = body

    out = Image.new("RGBA", (round(h * RATIO), h))
    wide, c = out.width, px(corner)
    for y0, y1, start, side in ((0, py(rail[0]), px(centre[0]), tiles[0]),
                                (h - py(rail[1]), h, px(centre[1]), tiles[1])):
        piece = art.crop((start, y0, w - start, y1))
        x = (wide - piece.width) // 2
        left_tile, right_tile = art.crop((c, y0, start, y1)), art.crop((w - start, y0, w - c, y1))
        if side == "left":
            right_tile = ImageOps.mirror(left_tile)
        elif side == "right":
            left_tile = ImageOps.mirror(right_tile)
        for a, b, tile in ((c, x, left_tile), (x + piece.width, wide - c, right_tile)):
            n = max(1, round((b - a) / tile.width)) // 2 * 2 + 1  # odd, so both ends match their neighbour
            for i in range(n):
                l, r = a + (b - a) * i // n, a + (b - a) * (i + 1) // n
                t = ImageOps.mirror(tile) if i % 2 else tile
                out.paste(t.resize((r - l, t.height), Image.Resampling.NEAREST), (l, y0))
        out.paste(piece, (x, y0))
    out.paste(art.crop((0, 0, c, h)), (0, 0))
    out.paste(art.crop((w - c, 0, w, h)), (wide - c, 0))
    if crest:
        out.alpha_composite(crest, ((wide - crest.width) // 2, 0))
    return out


def main() -> None:
    for name, cut in BORDERS.items():
        art = clean(Image.open(ART / f"border_{name}.png").convert("RGBA"))
        for kind, frame in (("frame", art), ("scene", widen(art, **cut))):
            frame.quantize(192, Image.Quantize.FASTOCTREE).save(PUBLIC / f"{kind}_{name}.png", optimize=True)


if __name__ == "__main__":
    main()
