#!/usr/bin/env python3
"""Builds the frames that surround a boss's stage from the border art.

  python3 scripts/scene-borders.py        (needs Pillow, numpy and scipy)

Reads art/borders/border_<name>.png and writes two frames to public/: frame_<name>.png,
the art as drawn (desktop, and beside a hero's sheet), and scene_<name>.png, widened
for the phone's full-width stage.

Stretching the art would smear its skulls and horns, so the corners and the
centrepiece keep their shape and the plain rail between them is repeated,
mirrored on every other tile so the joins line up. The right half of every frame is
the left half mirrored: the art was drawn by hand and its two sides don't match.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
ART, PUBLIC = ROOT / "art" / "borders", ROOT / "public"
RATIO = 1.68  # the wide frame's width / height; a boss's phone stage in style.css has the same number
TALLER = 1.66  # how much taller than the art the wide frame is, so its opening holds the whole boss

# Shares of the art's size. corner: where the left post ends. centre: where the
# top and bottom centrepieces start (each is mirrored for the right-hand side).
# rail: how deep the top and bottom rails are.
# post: the plain stretch of the side posts, repeated to make them taller.
# horns: (left, right, bottom, rail top) for art whose centrepiece spreads over the
# corners. Its top rail is hidden, so the bottom rail is flipped to stand in.
BORDERS = {
    "abyssal":   dict(corner=.24, centre=(.38, .38), rail=(.27, .24), post=(.40, .60)),
    "ancient":   dict(corner=.24, centre=(.36, .40), rail=(.30, .25), post=(.42, .62)),
    "dread":     dict(corner=.25, centre=(.32, .38), rail=(.27, .22), post=(.60, .70)),
    "eternal":   dict(corner=.24, centre=(.38, .38), rail=(.26, .23), post=(.42, .60)),
    "forsaken":  dict(corner=.28, centre=(.38, .40), rail=(.28, .22), post=(.66, .74)),
    "infernal":  dict(corner=.26, centre=(.40, .40), rail=(.30, .25), post=(.40, .62), horns=(.14, .86, .33, .13)),
    "ravager":   dict(corner=.26, centre=(.36, .40), rail=(.30, .25), post=(.42, .58)),
    "shadow":    dict(corner=.24, centre=(.40, .40), rail=(.28, .22), post=(.42, .62), horns=(.24, .76, .27, .08)),
    "titan":     dict(corner=.26, centre=(.38, .38), rail=(.29, .24), post=(.38, .60)),
    "undying":   dict(corner=.25, centre=(.32, .32), rail=(.28, .25), post=(.42, .62), horns=(.18, .82, .40, .13)),
}

# Dark art, where any white left is backing that showed through a gap.
WHITE_IS_BACKING = {"abyssal", "infernal", "shadow"}


def clean(art: Image.Image, white_is_backing: bool) -> Image.Image:
    """Clears what's left of the art's white backing: a fringe round the opening, and stray specks."""
    a = np.array(art)
    rgb, alpha = a[..., :3].astype(int), a[..., 3]
    white = (rgb.min(-1) > 130) & (rgb.max(-1) - rgb.min(-1) < 40)
    if white_is_backing:
        alpha[white] = 0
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


def middle(art: Image.Image) -> int:
    """The column its centrepieces are centred on: near the image's middle, seldom exactly on it."""
    a = np.array(art).astype(int)
    a[..., :3] *= a[..., 3:] > 0
    h, w = a.shape[:2]
    rows = np.r_[0:h * 3 // 10, h * 7 // 10:h]
    reach = w * 15 // 100
    def mismatch(x: int) -> float:
        return np.abs(a[rows, x - reach:x] - a[rows, x:x + reach][:, ::-1]).mean()
    return min(range(w * 45 // 100, w * 55 // 100), key=mismatch)


def mirror(art: Image.Image, axis: int) -> Image.Image:
    """The art left of the axis, and the same again mirrored."""
    half = art.crop((0, 0, axis, art.height))
    out = Image.new("RGBA", (axis * 2, art.height))
    out.paste(half, (0, 0))
    out.paste(ImageOps.mirror(half), (axis, 0))
    return out


def widen(art: Image.Image, corner: float, centre, rail, post, horns=None) -> Image.Image:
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

    # Taller posts: repeat their plain stretch, mirrored on every other tile.
    y0, y1, tall = py(post[0]), py(post[1]), round(h * TALLER)
    grown = Image.new("RGBA", (w, tall))
    grown.paste(art.crop((0, 0, w, y0)), (0, 0))
    grown.paste(art.crop((0, y1, w, h)), (0, tall - (h - y1)))
    tile, gap = art.crop((0, y0, w, y1)), tall - (h - y1) - y0
    n = max(1, round(gap / tile.height)) // 2 * 2 + 1
    for i in range(n):
        t, b = y0 + gap * i // n, y0 + gap * (i + 1) // n
        grown.paste((ImageOps.flip(tile) if i % 2 else tile).resize((w, b - t), Image.Resampling.NEAREST), (0, t))
    rails = ((0, py(rail[0])), (tall - py(rail[1]), tall))
    art, h = grown, tall

    out = Image.new("RGBA", (round(h * RATIO), h))
    wide, c = out.width, px(corner)
    for (y0, y1), start in zip(rails, map(px, centre)):
        piece = art.crop((start, y0, w - start, y1))
        x = (wide - piece.width) // 2
        tile = art.crop((c, y0, start, y1))
        for a, b in ((c, x), (x + piece.width, wide - c)):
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
        art = clean(Image.open(ART / f"border_{name}.png").convert("RGBA"), name in WHITE_IS_BACKING)
        art = mirror(art, middle(art))
        scene = widen(art, **cut)
        # Mirrored again, since the repeated rail can round a pixel differently on each side.
        for kind, frame in (("frame", art), ("scene", mirror(scene, scene.width // 2))):
            frame.quantize(192, Image.Quantize.FASTOCTREE).save(PUBLIC / f"{kind}_{name}.png", optimize=True)


if __name__ == "__main__":
    main()
