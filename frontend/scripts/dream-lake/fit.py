"""What a phone keeps of the lake, cut to what it shows (plan 360).

    python3 fit.py FOLDER LAKE.json

Reads the pictures build.mjs has just made in FOLDER and writes beside them
the ones the app moves. A layer that is one picture and nothing else is kept
by the browser at the picture's own size, whatever it is laid out at and
however near it comes; anything else that moves in a perspective is drawn
again as large as it is ever seen, and a phone ran out of textures as the
train came (2026-12-26). So each picture that moves is made here as big as it
is seen, and no bigger:

- a car, its people and what is behind them, at three sizes (`-s`, `-m`, `-l`:
  a laying of LAKE's `laid` names its own), and a dot of its ceiling;
- the clouds (`drift*`), for the phone and for the desk, turned round so that the
  part of their strip that is ever seen there is one picture, and no join of it;
- the air (`sky`), as far down as it is seen, its top melted into the one colour a
  taller frame shows, its stars on it; and where the brightest of them are
  (`glints`, in LAKE.json), over which the app sets a `glint` that breathes;
- the phone's place, part by part (`PLACE`): it is there the whole time, and asked
  for more than the train did;
- the light round the dial's disc (`glow`), which breathes: it was a sheet as
  wide as the screen, drawn at every density; and that disc's shade.

What it cuts whole from (`clouds*`, `star*`, `air`, `car-cast`) it takes away, so
it runs on what build.mjs has just made. Deterministic but for the encoder; only
numpy, scipy and Pillow.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

OUT, LAKE = Path(sys.argv[1]), Path(sys.argv[2])
POINTS = 88                                             # a car's, to the metre (build.mjs)
# How big a car is seen at each: points to the metre along it, and up it. A
# phone three times as dense as its layout, a desk twice.
SIZES = {'s': (22, 34), 'm': (34, 56), 'l': (60, 80)}
# And how finely it is kept: down the line it is small, and goes by.
FINE = {'s': 58, 'm': 60, 'l': 65}
# The planes behind the glass are laid out smaller (dreamTrain.js, INSIDE).
PLANES = {'near': .85, 'far': .6}
# What is ever seen of the clouds' strip, as shares of it from the frame's middle
# (print/dreamLake.js, `drift`), and how wide its picture is.
DRIFT = {'': (-.275, .15, 608), '-wide': (-.405, .28, 2104)}
# How far down its frame the air is seen: past there the shore and the platform
# are all there is. And how wide its picture is, with stars on it and without.
SKY = {'': (.74, 540, 180), '-wide': (.78, 1350, 960)}
# How wide the phone's place is kept, part by part: what is looked at finer than
# the water's glitter and the lights along the shore. (The desk has the memory.)
PLACE = {'far': 756, 'near': 810, 'wave': 540, 'town': 540}


def shrunk(im, w, h):
    """Smaller, its colour weighed by how much of it is there."""
    return im.convert('RGBa').resize((round(w), round(h)), Image.LANCZOS, reducing_gap=4).convert('RGBA')


def save(im, name, q=78, thin=80):
    im.save(OUT / f'{name}.webp', quality=q, alpha_quality=thin, method=6)


def read(name):
    return Image.open(OUT / f'{name}.webp').convert('RGBA')


# What the train's windows throw is a glow: half of it says as much.
if (OUT / 'car-cast.webp').exists():
    im = read('car-cast')
    save(shrunk(im, im.width / 2, im.height / 2), 'car-throw', 80, 100)
    (OUT / 'car-cast.webp').unlink()


def hexed(c):
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], float)


# The two ends of a car's ceiling, from its lamps back.
for time, ends in (('day', ('e9eef0', 'b4c0c8')), ('night', ('fff8e6', 'f6dcb0'))):
    top, foot = map(hexed, ends)
    down = (np.arange(16)[:, None, None] + .5) / 16
    Image.fromarray((top + (foot - top) * down).round().astype('uint8').repeat(16, 1)).save(OUT / f'car-ceiling-{time}.webp', lossless=True, method=6)

# The disc's shade on the sky: its own light close round it, and under that
# what it keeps off the clouds (it was two box-shadows, 34 and 22 wide).
N, R = 256, 98 + 62
y, x = ((np.mgrid[:N, :N] + .5) / N * 2 - 1) * R
light, dark = (.4 * ndimage.gaussian_filter((np.hypot(x, y) < 98).astype(float), 17 * N / 2 / R),
               .45 * ndimage.gaussian_filter((np.hypot(x, y - 8) < 98).astype(float), 11 * N / 2 / R))
a = light + dark * (1 - light)
shade = np.concatenate([(light[..., None] * hexed('bee6ff') + (dark * (1 - light))[..., None] * hexed('020a3c')) / np.maximum(a, 1e-6)[..., None], a[..., None] * 255], 2)
Image.fromarray(shade.round().clip(0, 255).astype('uint8')).save(OUT / 'foil-shade.webp', quality=80, alpha_quality=90, exact=True, method=6)

# Its colours, and how strong (print/dreamLake.js, `disc`); and a cleared day's,
# the seal's (index.css, --tpr-seal-glow; TodayDial.jsx, SEAL_GLOW).
GLOWS = {'day': ('ffffff', .7), 'night': ('6fb8ff', .5), 'seal': ('e98066', .42)}
# The disc's radius on the phone and at the desk; the light ends 70 past it.
DISCS = {'': 98, '-wide': 117}
for name, (hue, strong) in GLOWS.items():
    for frame, r in DISCS.items():
        N = 256
        y, x = (np.mgrid[:N, :N] + .5) / N * 2 - 1
        a = np.interp(np.hypot(x, y) * (r + 70), [r, r + 24, r + 70], [strong, strong * .35, 0])
        glow = np.zeros((N, N, 4), 'uint8')
        glow[..., :3] = hexed(hue)
        glow[..., 3] = np.round(a * 255)
        Image.fromarray(glow).save(OUT / f'glow-{name}{frame}.webp', lossless=True, exact=True, method=6)

for time, band in (('day', '4a90dc'), ('night', '0d2460')):
    for size, (x, y) in SIZES.items():
        for part in ('body', 'side', 'tail'):
            im = read(f'car-{part}-{time}')
            save(shrunk(im, im.width * x / POINTS, im.height * y / POINTS), f'car-{part}-{size}-{time}', FINE[size])
        for who in ('lead', 'a', 'b'):
            for part, less in (('far', PLANES['far']), ('near0', PLANES['near']), ('near1', PLANES['near'])):
                # Down the line nobody is seen to look up.
                if part == 'near1' and size != 'l':
                    continue
                im = read(f'car-{who}-{part}-{time}')
                save(shrunk(im, im.width * x * less / POINTS, im.height * y * less / POINTS), f'car-{who}-{part}-{size}-{time}', FINE[size])
    # The clouds' strip joins its own end: turned round, then cut.
    for i in range(6):
        was = OUT / f'clouds{i}-{time}.webp'
        if not was.exists():
            continue
        x = np.asarray(Image.open(was).convert('RGBA'))
        W = x.shape[1]
        for frame, (lo, hi, wide) in DRIFT.items():
            lo, hi = round(lo * W), round(hi * W)
            cut = Image.fromarray(np.roll(x, -lo, 1)[:, :hi - lo])
            save(shrunk(cut, wide, cut.height * wide / cut.width) if cut.width > wide else cut, f'drift{i}-{time}{frame}', 62, 70)
        was.unlink()

lake = json.loads(LAKE.read_text())
for name, parts in lake.items():
    air = OUT / f'{name}-air.webp'
    if not air.exists():
        continue
    frame, time = ('-wide' if name.endswith('-wide') else ''), name.split('-')[1]
    down, starred, plain = SKY[frame]
    x = np.asarray(Image.open(air).convert('RGB'), float)
    air.unlink()
    # The sky over the lake is one colour at its top (dreamLake.js, `band`).
    there = np.clip((np.arange(x.shape[0]) + .5) / x.shape[0] / .13, 0, 1)[:, None, None]
    x = x * there + hexed({'day': '4a90dc', 'night': '0d2460'}[time]) * (1 - there)
    hands = [OUT / f'{name}-star{i}.webp' for i in range(3)]
    wide = plain
    if all(h.exists() for h in hands):
        wide = starred
        layers = [np.asarray(Image.open(h).convert('RGBA'), float) / 255 for h in hands]
        H, W = layers[0].shape[:2]
        deep = parts['star0'][3]
        x = np.asarray(Image.fromarray(x.round().astype('uint8')).resize((W, round(H / deep)), Image.BICUBIC), float) / 255
        # Two of the hands breathed: each held at the middle of its breath.
        for k, y in enumerate(layers):
            a = y[..., 3:] * (1. if not k else .62)
            x[:H] = x[:H] * (1 - a) + y[..., :3] * a
        x *= 255
        # The brightest of those two, well apart: they breathe.
        lum = ndimage.gaussian_filter(sum(y[..., 3] * y[..., :3].mean(2) for y in layers[1:]), 1.6 * W / 1080)
        glints = []
        peaks = (lum == ndimage.maximum_filter(lum, 9)) & (lum > .02)
        for v, u in sorted(zip(*np.nonzero(peaks)), key=lambda q: -lum[q]):
            if v < .06 * H or not .03 * W < u < .97 * W:
                continue
            if all(np.hypot(u - a, v - b) > .085 * W for a, b, _ in glints):
                glints.append((int(u), int(v), float(lum[v, u])))
            if len(glints) == 18:
                break
        top = max(g[2] for g in glints)
        for h in hands:
            h.unlink()
    x = x[:round(x.shape[0] * down)]
    im = Image.fromarray(x.clip(0, 255).round().astype('uint8'))
    im.resize((wide, round(im.height * wide / im.width)), Image.LANCZOS).save(OUT / f'{name}-sky.webp', quality=92, method=6)
    lake[name] = {'sky': [0, 0, 1, down], **{k: v for k, v in parts.items() if k != 'air' and not k.startswith('star')}}
    if wide == starred:
        lake[name]['glints'] = [[round(u / W, 4), round(v / H * deep, 4), round(.55 + .45 * g / top, 2)] for u, v, g in glints]
for name, parts in lake.items():
    for part in parts:
        wide = PLACE.get(part.rstrip('0123456789'))
        if name.endswith('-wide') or not wide:
            continue
        im = read(f'{name}-{part}')
        # A share of the frame, so a part that is not as wide as it is stays so.
        w = round(wide * parts[part][2])
        if im.width > w:
            save(shrunk(im, w, im.height * w / im.width), f'{name}-{part}', 84, 90)
N = 48
yy, xx = (np.mgrid[:N, :N] + .5) / N * 2 - 1
r = np.hypot(xx, yy)
glow = (np.exp(-(r / .13) ** 2) + .32 * np.exp(-(r / .38) ** 2)).clip(0, 1) * np.clip((1 - r) * 4, 0, 1)
glint = np.zeros((N, N, 4), 'uint8')
glint[..., :3] = (232, 243, 255)
glint[..., 3] = (glow * 255).round()
Image.fromarray(glint).save(OUT / 'glint-night.webp', quality=90, alpha_quality=100, method=6)


def lines(parts):
    return ',\n'.join(f'    "{k}": {json.dumps(v)}' for k, v in parts.items())


LAKE.write_text('{\n' + ',\n'.join(f'  "{k}": {{\n{lines(v)}\n  }}' for k, v in lake.items()) + '\n}\n')
