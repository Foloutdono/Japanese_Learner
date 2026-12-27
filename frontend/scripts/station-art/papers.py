"""紙 — the station's two papers (plan 368).

    python3 scripts/station-art/papers.py OUT

washi.webp  what lies over the day's cream: kozo fibres, light and dark, and
            next to none of a hand-made sheet's cloudiness, which is the one
            thing the eye finds again in the next tile over;
sumi.webp   the same sheet dyed: nearly all shade, a few pale fibres left.

Both are tiles that meet themselves on every side, with alpha: the colour
under them is the stylesheet's (--sheet). 512 px, laid at 384."""
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

N = 512


def cloud(sigma, seed):
    a = gaussian_filter(np.random.default_rng(seed).standard_normal((N, N)), sigma, mode='wrap')
    return (a - a.min()) / (a.max() - a.min())


def fibres(count, seed, over=3):
    """Long threads that wander, each drawn again past every edge."""
    r, size = np.random.default_rng(seed), N * over
    im = Image.new('L', (size, size), 0)
    pen = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.uniform(0, size, 2)
        a, bend, length = r.uniform(0, 2 * np.pi), r.normal(0, .012), r.uniform(26, 96) * over
        pts = []
        for _ in range(int(length / 6)):
            pts.append((x, y))
            x, y, a = x + np.cos(a) * 6, y + np.sin(a) * 6, a + bend + r.normal(0, .05)
        ink, width = int(r.uniform(60, 220)), int(r.integers(1, 3))
        for dx in (-size, 0, size):
            for dy in (-size, 0, size):
                pen.line([(px + dx, py + dy) for px, py in pts], fill=ink, width=width)
    return np.asarray(im.resize((N, N), Image.LANCZOS)) / 255


def sheet(light, la, dark, da, path):
    """The light over the dark, as one picture with its alpha."""
    alpha = la + da * (1 - la)
    out = np.zeros((N, N, 4))
    for c in range(3):
        out[..., c] = np.where(alpha > 0, (light[c] * la + dark[c] * da * (1 - la)) / np.maximum(alpha, 1e-6), 0)
    out[..., 3] = alpha * 255
    Image.fromarray(out.round().clip(0, 255).astype(np.uint8)).save(path, quality=36, alpha_quality=36, method=6)


def main(out):
    pale, deep, mist, grain = fibres(230, 1), fibres(170, 2), cloud(26, 3), cloud(1.4, 4)
    light = np.clip(pale * .5 + (mist - .5) * .05 + (grain - .5) * .05, 0, 1)
    dark = np.clip(deep * .42 + (.5 - mist) * .05 + (.5 - grain) * .05, 0, 1)
    sheet((255, 252, 240), light * .55, (120, 92, 52), dark * .34, f'{out}/washi.webp')
    sheet((214, 205, 190), light * .15, (0, 0, 0), dark * .34, f'{out}/sumi.webp')


if __name__ == '__main__':
    main(sys.argv[1])
