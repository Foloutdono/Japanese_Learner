"""夢の湖 — Dream lake's pictures, finished and drawn (plan 360).

Called by build.mjs, which renders the scene (sky.cpp, scene.py) and sets
the type and the masks first. Everything here is light in linear, set in
sRGB once at the end:

  finish    the scene's floats to a picture: a bloom, a soft lens, a grain
  ribbon    the inner screens' ground: ribbons of light on a slow ramp
  disc      Today's dial: a disc's data side, its light split by the
            grooves, and the printed label the count is set on
  mark      the 辻 in chrome, its road a lime sweet: a skin blown up inside
            the drawn outline, then lit
  figures   the ten figures of a new level, in the same chrome, on a strip
  train     a bullet train in profile, for a duel's two tracks
  still     the station's print, sized for the two styles' miniature
"""
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur, map_coordinates, median_filter, zoom
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import cg

import maglev


def lin(h):
    return np.array([((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92
                     for v in (h >> 16 & 255, h >> 8 & 255, h & 255)])


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - .055)


def ramp(t, stops):
    t = np.clip(t, stops[0][0], stops[-1][0])
    at = [s[0] for s in stops]
    return np.dstack([np.interp(t, at, [lin(s[1])[c] for s in stops]) for c in range(3)])


def write(y, out, q, thin=100):
    """`thin` is how well its alpha is kept: vapour does with less."""
    im = Image.fromarray((np.clip(y, 0, 1) * 255 + .5).astype('u1'), 'RGBA' if y.shape[2] == 4 else 'RGB')
    im.save(out, quality=int(q), alpha_quality=int(thin), method=6)


# ── the scene ──

def load(f):
    w, h = np.fromfile(f, '<i4', 2)
    return np.fromfile(f, '<f4', offset=8).reshape(h, w, -1)


def shoulder(x):
    return np.where(x < .7, x, .7 + .3 * (1 - np.exp(-(x - .7) / .3)))


def vignette(h, w, top=0., foot=1.):
    """The corners' shade, over a band of the frame."""
    yy, xx = np.meshgrid(np.linspace(top, foot, h), np.linspace(0, 1, w), indexing='ij')
    return (1 - .06 * np.clip(np.hypot(xx - .5, yy - .5) * 1.4 - .35, 0, 1))[..., None]


def finish(f, out, exposure=1., bloom=.22, q=82):
    x = load(f)
    h, w, _ = x.shape
    s = min(w, h) / 780
    hi = np.clip(x - .62, 0, 4)
    x = x + sum(blur(hi, (r * s, r * s, 0)) for r in (4, 14, 44)) / 3 * bloom * 3
    x = x * .7 + blur(x, (1.2 * s, 1.2 * s, 0)) * .3
    x = x * exposure
    y = srgb(shoulder(x)) * vignette(h, w)
    y = y + np.random.default_rng(1).normal(0, .004, (h, w, 1))
    write(y, out, q)


# ── the scene in parts, for the app to move ──
#
# Each is finished as the whole is, over the sky it stands before, then
# taken off it again: what it adds to the picture and how much of the sky
# it hides, so that laid back on that sky it is the same picture, its own
# light spilling round it. A part is cut to what is in it, and the place of
# the cut in the frame is written where it was rendered (a .json), for
# build.mjs to gather.

def lay(y, a, out, q, top, foot, whole=False, thin=100):
    h, w = a.shape
    a = np.clip(np.maximum(a, y.max(2)), 0, 1)
    y = np.clip(y / np.maximum(a, 1e-4)[..., None], 0, 1)
    on = a > 1.5 / 255
    rows, cols = np.flatnonzero(on.any(1)), np.flatnonzero(on.any(0))
    y0, y1, x0, x1 = (0, h, 0, w) if whole else (rows[0], rows[-1] + 1, cols[0], cols[-1] + 1)
    write(np.dstack([y, a])[y0:y1, x0:x1], out, q, thin)
    deep = (foot - top) / h
    box = [x0 / w, top + y0 * deep, (x1 - x0) / w, (y1 - y0) * deep]
    with open(out.split('/')[-1].replace('.webp', '.json'), 'w') as f:
        f.write('[%s]' % ', '.join(f'{v:.5f}' for v in box))


def part(f, sky, out, behind=None, exposure=1., bloom=.22, top=0., foot=1., btop=0., bfoot=1., q=82, shine=1., tall=0.):
    """A part of the place. `sky` is the air behind it, the whole frame; and
    where another part stands between the two, `behind` is that one, from
    `btop` to `bfoot`: the far windows shine on the dark shore, and lit over
    the sky they would come off it green. `tall` is the whole frame's rows: a
    band is a row more or less than its share of them, and worked out from a
    thin one they put what is behind it some rows off."""
    x, b = load(f), load(sky)
    h, w = x.shape[:2]
    full = round(tall or h / (foot - top))
    foot = top + h / full
    b = zoom(b, (full / b.shape[0], w / b.shape[1], 1), order=1)
    if behind:
        k = load(behind)
        at = slice(round(btop * full), round(btop * full) + k.shape[0])
        b[at] = k[..., :3] + b[at] * (1 - np.clip(k[..., 3:], 0, 1))
    b = b[round(top * full):][:h]
    a, x = np.clip(x[..., 3:], 0, 1), x[..., :3]
    s = min(w, full) / 780
    soft = lambda v: v * .7 + blur(v, (1.2 * s, 1.2 * s, 0)) * .3
    # Its own light, over what the sky gives there.
    hi = np.clip(x + b * (1 - a) - .62, 0, 4) - np.clip(b - .62, 0, 4)
    glow = sum(blur(np.clip(hi, 0, 4), (r * s, r * s, 0)) for r in (4, 14, 44)) * bloom * shine
    a, x = soft(a), soft(x)
    shade = vignette(h, w, top, foot)
    over = srgb(shoulder((x + b * (1 - a) + glow) * exposure)) * shade
    under = srgb(shoulder(b * exposure)) * shade
    y = np.clip(over - (1 - a) * under, 0, 1)
    grain = np.random.default_rng(1).normal(0, .004, (h, w, 1)) * (a > .5)
    lay(y + grain * a, a[..., 0], out, q, top, foot)


def lone(f, out, exposure=1., q=80, bloom=0., melt=0., thin=100):
    """What is moved over any of it, cloud, wave, star or car: its own
    colour. `melt` is the rows its foot goes out over, so that an edge laid
    under something leaves no line of its own."""
    x = load(f)
    if x.shape[2] == 3:                     # a light: what it adds is all it is
        x = np.dstack([x, x[..., 0] * 0])
    if melt:
        x = x * np.clip((x.shape[0] - 1 - np.arange(x.shape[0])) / melt, 0, 1)[:, None, None]
    y, a = own(x, exposure, bloom)
    lay(y, a, out, q, 0., 1., whole=True, thin=thin)


def own(x, exposure, bloom=0.):
    """A picture's own colour, laid on nothing, and how much it hides."""
    a, c = np.clip(x[..., 3], 0, 1), np.maximum(x[..., :3], 0)
    y = srgb(shoulder(c / np.maximum(a, 1e-3)[..., None] * exposure)) * a[..., None] if a.any() else srgb(shoulder(c * exposure))
    if bloom:
        # Lit from within, it lights the air round it.
        s = x.shape[0] / 333
        glow = sum(blur(np.clip(c - .62, 0, 4), (r * s, r * s, 0)) for r in (2, 6, 14)) * bloom
        y = np.clip(y + srgb(glow) * (1 - y) * .5, 0, 1)
    return y, a


def noses(f, even, odd, count, exposure=1., q=74):
    """The train's nose at `count` places down the line (scene.py's `nose`),
    dealt by turns to two sheets, five across, so that the app can melt each
    into the next. It goes out where the car's side takes over."""
    x = load(f)
    count = int(count)
    x = x.reshape(count, x.shape[0] // count, x.shape[1], 4)
    w = x.shape[2]
    x = x * smooth(w - 1, w * (1 - .45 / 6), np.arange(w))[None, None, :, None]
    # Its glow stops short of the next one's cell, or a line of it is seen there.
    x[:, :3] = x[:, -3:] = 0
    x[:, :, :3] = 0
    # What it hides comes off the render unsmoothed, grain and all, and grain
    # is most of what such a picture weighs.
    pane = round(w * .6)
    for c in x:
        c[:, :pane, 3] = median_filter(c[:, :pane, 3], 5)
    for first, out in ((0, even), (1, odd)):
        cells = [own(c, float(exposure), .10) for c in x[first::2]]
        cells += [(cells[0][0] * 0, cells[0][1] * 0)] * (-len(cells) % 5)
        y, a = (np.concatenate([np.concatenate([c[i] for c in cells[r:r + 5]], 1) for r in range(0, len(cells), 5)]) for i in (0, 1))
        lay(y, a, out, q, 0., 1., whole=True, thin=60)


# How far before its own front a car is drawn: under the tail of the one
# before it, whose round end shows it (dreamTrain.js has the same).
FRONT = 1.75


# Where the last car's tail begins, from its front: the cab's back wall.
TAIL = 11.2


def coach(f, out, lead=0., rear=0., exposure=1., bloom=0., dark=.012, q=70, thin=60):
    """A car's side (scene.py's `side`), with what joins it to the next: past
    its tail a pleated bellows, as far as the gap, along the tail's own curve;
    and, but for the lead, its front, which the one before it curves over. The
    last (`rear`) has nobody behind it: past its cab's back wall it is a nose
    that looks the other way, with its own sky on it, and nothing seen through."""
    x = load(f)
    h, w = x.shape[:2]
    points = w / (maglev.LEN + maglev.GAP)
    gap = maglev.GAP * points
    xx = np.arange(w)[None, :]
    on = x[..., 3] > .5
    rows = np.flatnonzero(on[:, :w // 2].any(1) & on[:, w // 2:].any(1))
    tail = np.zeros(h)
    tail[rows] = [np.flatnonzero(on[r])[-1] + 1 for r in rows]
    tail[rows] = blur(median_filter(tail[rows], 5), 1.2)
    far = xx - tail[:, None]                                    # past the tail, in points
    t = np.clip(far / gap, 0, 1)
    pleat = .55 + .45 * np.cos(far * 2 * np.pi / (points * .085))
    high = 1 - np.arange(h)[:, None] / h
    tone = dark * (.35 + 1.5 * high ** 2) * pleat * (.45 + .55 * t)
    a = np.clip(far + 1.5, 0, 1) * np.clip(gap - far, 0, 1)
    head, foot = rows[0] + .10 * points, rows[-1] - .07 * points  # a hand smaller than the car
    a = a * smooth(head - 1, head + 1, np.arange(h))[:, None] * smooth(foot + 1, foot - 1, np.arange(h))[:, None]
    joint = np.dstack([tone * a * k for k in (.85, 1., 1.25)] + [a])
    if rear:
        t = smooth(TAIL - .2, TAIL + 2.6, xx / points)[..., None]
        x = x * (1 - t) + load(f + '.round') * t
        a = np.clip(x[..., 3:], 0, 1)
        shut = np.where(xx[..., None] > TAIL * points, np.clip(a / .6, 0, 1), a)
        x = np.concatenate([x[..., :3] + (shut - a) * dark, shut], -1)
    else:
        x = x + joint * (1 - np.clip(x[..., 3:], 0, 1))
    if not lead:
        ahead = round(FRONT * points)
        front = np.repeat(x[:, 2:6].mean(1, keepdims=True), ahead, 1)
        under = np.arange(ahead)[None] + w - ahead - tail[:, None]
        front = front * np.clip(under - gap * .4, 0, 1)[..., None]
        x = np.concatenate([front, x], 1)
        x[:, ahead:ahead + 2] = x[:, ahead + 2:ahead + 3]       # no seam between the two
    y, a = own(x, exposure, bloom)
    lay(y, a, out, q, 0., 1., whole=True, thin=thin)


# From where to where round us, in degrees right of ahead, the train's side
# can be a mirror of (dreamTrain.js has the same).
MIRRORS = (5., 130.)


def gloss(env, out, exposure=1., gain=1., glass=1.):
    """What the train's side gives back of the sky as it goes by: a strip as
    high as it is and as long as all it can mirror, which stands still while
    the train slides under it. Its crown has the sky, its middle the shore,
    its skirt the lake. `glass` is how much of it its windows give: by night
    what is lit within is brighter."""
    e = load(env)
    h, w = e.shape[:2]
    e = blur(e, (h / 260, w / 520, 0), mode=('nearest', 'wrap', 'nearest'))
    x, z = maglev.section().T
    dx, dz = np.gradient(x), np.gradient(z)
    l = np.hypot(dx, dz)
    H, W = 128, 768
    zs = maglev.SPAN[1] - (np.arange(H) + .5) / H * (maglev.SPAN[1] - maglev.SPAN[0])
    # Which way it faces: out, and up.
    no, nu = np.interp(zs, z, dz / l)[:, None], np.interp(zs, z, -dx / l)[:, None]
    az = np.radians(MIRRORS[0] + (np.arange(W) + .5) / W * (MIRRORS[1] - MIRRORS[0]))[None]
    turn = np.clip(np.radians(122.8) - az, -1.4, 1.4)
    up = (zs[:, None] - .3) / 19 * np.cos(turn)
    into = np.cos(turn) * no - up * nu
    el = np.arctan2(up + 2 * into * nu, np.hypot(-np.cos(turn) + 2 * into * no, np.sin(turn)))
    at = lambda el_: np.stack([map_coordinates(e[..., c], [np.clip((.5 - el_ / np.pi) * h - .5, 0, h - 1), np.broadcast_to(((az / (2 * np.pi) + .25) % 1) * w, el_.shape)], order=1, mode='grid-wrap') for c in range(3)], -1)
    sky = at(np.abs(el))
    # The lake is the sky again, darker; between the two, the far hills.
    lake = smooth(.004, -.02, el)[..., None]
    c = sky * (1 - lake) + (sky * .42 + sky.mean((0, 1)) * [.10, .20, .26]) * lake
    hill = np.exp(-((el - .022) / .020) ** 2)[..., None]
    c = c * (1 - .72 * hill)
    fres = .045 + .955 * (1 - np.clip(into / np.sqrt(1 + up ** 2), 0, 1)) ** 5
    c = c * (fres * gain * smooth(maglev.TOP + .02, maglev.TOP - .22, zs)[:, None] * smooth(maglev.LOW - .02, maglev.LOW + .12, zs)[:, None])[..., None]
    pane = smooth(maglev.SILL - .14, maglev.SILL + .02, zs) * smooth(maglev.HEAD + .14, maglev.HEAD - .02, zs)
    c = c * (1 - (1 - glass) * pane)[:, None, None]
    y = srgb(shoulder(c * exposure))
    lay(y, y[..., 0] * 0, out, 84, 0., 1., whole=True)


def cast(f, out, gain=1.):
    """How much of the train's light falls on each place (scene.py's `cast`):
    a mask, for the app to show the light through as it goes by."""
    x = load(f)
    v = (x[..., :3] * (.35, .5, .15)).sum(2)
    v = blur(v, 1.2)[::2, ::2]
    # What light creeps round to what faces us is none: the sign's face.
    a = np.clip((srgb(shoulder(v * gain)) - .1) / .9, 0, 1)
    im = Image.fromarray((np.dstack([a * 0 + 1] * 3 + [a]) * 255 + .5).astype('u1'), 'RGBA')
    im.save(out, quality=1, method=6)


def shine(to):
    """The train's light, on the move: what a car's windows throw down on what
    it goes by, sharp under the sill and spread as it falls; and the glare of
    its lamps."""
    # A metre is 24 of it; three spare at each end.
    m, W, H = 24, round((maglev.LEN + 6) * 24), 192
    x = np.zeros(W)
    panes, doors = maglev.windows(False)
    for a, b, k in [(*p, 1.) for p in panes] + [(d, d + maglev.DOOR, .9) for d in doors]:
        x[round((3 + maglev.LEN - b) * m):round((3 + maglev.LEN - a) * m)] = k
    down = np.linspace(0, 1, H)
    a = np.stack([blur(x, (.10 + 1.5 * d ** 1.3) * m) for d in down])
    a = a / a.max() * smooth(0, .035, down)[:, None] * smooth(1, .72, down)[:, None]
    c = np.array([1, .82, .52]) * (1 - down[:, None, None] ** .6) + np.array([1, .62, .32]) * down[:, None, None] ** .6
    write(np.dstack([np.repeat(c, W, 1), np.clip(a * 1.1, 0, 1)]), f'{to}/car-cast.webp', 82)
    # The glare: a hot middle, a wide breath, and the lens's own thin stroke.
    y, x = np.mgrid[-1:1:320j, -1:1:320j]
    r = np.hypot(x, y)
    a = np.exp(-(r / .062) ** 2) + .62 * np.exp(-r / .10) + .26 * np.exp(-(r / .44) ** 2)
    a = a + .60 * np.exp(-np.abs(y) / .012) * np.exp(-np.abs(x) / .28) + .22 * np.exp(-np.abs(x) / .012) * np.exp(-np.abs(y) / .12)
    a = np.clip(a, 0, 1) * smooth(1, .72, r)
    hot = np.clip(a * 1.5, 0, 1)[..., None]
    write(np.dstack([np.array([.62, .84, 1]) * (1 - hot) + np.array([.97, .99, 1]) * hot, a]), f'{to}/car-glare.webp', 82)


def ripple(f, out, focal, hz, ar, top, foot, eye=4.):
    """Where the lake gives a light back: on the faces of its ripples that look
    at us, close and thin far off and long near by, inside the water's own
    outline (a wave of it, `f`). A mask."""
    water = np.clip(load(f)[..., 3], 0, 1)[::2, ::2]
    H, W = water.shape
    v, u = np.meshgrid(top + (np.arange(H) + .5) / H * (foot - top), (np.arange(W) + .5) / W, indexing='ij')
    z = eye * focal / np.maximum(v - hz, 1e-3)
    x, dz = (u - .5) * ar / focal * z, z * z / (eye * focal) * (foot - top) / H
    rng = np.random.default_rng(4)
    n, all_ = 0, 0
    for long, deep, much in ((5.2, 1.3, .55), (2.1, .52, .9), (.9, .22, 1.), (.42, .10, .8)):
        g = rng.random((256, 256))
        i, j = np.floor(z / deep), np.floor(x / long)
        a, b = z / deep - i, x / long - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        at = lambda p, q: g[(i + p).astype(int) % 256, (j + q).astype(int) % 256]
        w = much * np.clip(1.5 - dz / deep, 0, 1)          # finer than a row of the picture, it is even
        n = n + w * ((at(0, 0) * (1 - b) + at(0, 1) * b) * (1 - a) + (at(1, 0) * (1 - b) + at(1, 1) * b) * a - .5)
        all_ = all_ + w * w
    a = smooth(-.55, 1.15, n / np.sqrt(all_ + .04) * 3.2)
    im = Image.fromarray((np.dstack([a * 0 + 1] * 3 + [a * water]) * 255 + .5).astype('u1'), 'RGBA')
    im.save(out, quality=1, alpha_quality=70, method=6)


def mist(out, hue):
    """The breath that lies on the lake at the foot of the far shore: a strip
    that joins its own end, in long banks with holes in them."""
    rng, (H, W) = np.random.default_rng(12), (72, 1024)
    n = sum(k * (lambda b: b / b.std())(blur(rng.normal(size=(H, W)), s, mode=('nearest', 'wrap'))) for k, s in ((1., (10, 80)), (.62, (6, 35)), (.34, (2.6, 13)), (.14, (1.2, 5))))
    y = np.linspace(0, 1, H)[:, None]
    a = smooth(-.7, 2.1, n / 1.24 + 1.1 * np.exp(-((y - .66) / .20) ** 2) - .45) * smooth(0, .45, y) * smooth(1, .80, y)
    write(np.dstack([a * 0 + k for k in srgb(lin(hue))] + [a * .85]), out, 60)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wet(src, out, gain=1.):
    """A car as the lake gives it back, from its side: ripples draw what is
    lit out long, up and down."""
    im = Image.open(src).convert('RGBA')
    x = np.asarray(im.resize((im.width // 4, im.height // 4), Image.LANCZOS)).astype('f4') / 255
    x = np.pad(np.dstack([x[..., :3] ** 2.2 * x[..., 3:], x[..., 3]]), ((60, 60), (0, 0), (0, 0)))
    x = blur(x, (11, 1.6, 0))[60:-60]
    tint = np.array([1.1, .80, .48] if gain > 1 else [1, 1, 1])        # by night it is lamplight
    write(np.dstack([srgb(x[..., :3] / np.maximum(x[..., 3:], 1e-3) * gain * tint), x[..., 3]]), out, 80)


# ── the ground ──

def ribbon(W, H, out, stops, lines, cy=.42, amp=.10, q=80, glow=(), n=64, tilt=-.10, strength=1.0, width=1.0):
    if 'heat' not in out and n:
        # The ramp alone, small, for the pages where the app's own ribbons go
        # by over it (chrome/DreamFlow.jsx).
        ribbon(W // 2, H // 2, out.replace('ground', 'ramp'), stops, lines, q=95, glow=glow, n=0, tilt=tilt)
    yy, xx = np.mgrid[0:H, 0:W].astype('f4')
    u, v = xx / W, yy / H
    c = ramp(v + (u - .5) * tilt, stops)
    for gx, gy, gr, gc, ga in glow:
        c = c + lin(gc) * (ga * np.exp(-(((u - gx) * W / H) ** 2 + (v - gy) ** 2) / gr ** 2))[..., None]
    for i in range(n):
        t = i / (n - 1)
        ph = t * 2.3
        s = .55 + .45 * np.sin(t * 9.1 + u * 2.2)
        y0 = (cy + (t - .5) * amp * 1.3 * np.sin(u * 2.6 + .6 + t * .4) + amp * np.sin(u * 3.4 + ph) * .62
              + amp * .30 * np.sin(u * 7.1 - ph * 1.7) + (u - .5) * tilt)
        dy = np.gradient(y0, axis=1) * H
        d = np.abs(v - y0) * H / np.sqrt(1 + dy ** 2)
        w = (.55 + 1.1 * (i % 9 == 0)) * width * H / 1688
        li = (w / (w + d)) ** 1.6 * (1.0 if i % 9 == 0 else .42) * s
        fade = .25 + .75 * np.sin(np.pi * np.clip(u * .9 + .05, 0, 1))
        col = ramp(np.full((1, 1), t), [(j / (len(lines) - 1), k) for j, k in enumerate(lines)])[0, 0]
        c = c + col * (li * fade * strength)[..., None] * .85
    c = np.where(c < .8, c, .8 + .2 * (1 - np.exp(-(c - .8) / .2)))
    write(srgb(c) + np.random.default_rng(1).normal(0, .004, (H, W, 1)), out, q)


NIGHT = dict(
    lines=[0x57d7ff, 0xaef6ff, 0xc9ff62, 0xff9fb6, 0x6fb7ff])
DAY = dict(
    lines=[0xffffff, 0xffffff, 0xeaffc0, 0xffd6df, 0xffffff])


def grounds(to):
    ribbon(780, 1688, f'{to}/ground-night.webp', [(0, 0x030a2c), (.30, 0x071d62), (.66, 0x0a4a8c), (1, 0x0f8a9c)],
           cy=.60, amp=.13, strength=1.15, glow=[(.85, .66, .34, 0x2bbcd8, .34), (.0, .62, .22, 0xff8fa6, .16)], **NIGHT)
    ribbon(780, 1688, f'{to}/ground-day.webp', [(0, 0x7cc4f5), (.4, 0xa9dcfa), (.75, 0xcdf0fc), (1, 0xeafcf6)],
           cy=.55, amp=.14, strength=1.3, glow=[(.8, .2, .4, 0xffffff, .16)], **DAY)
    ribbon(1600, 1000, f'{to}/ground-night-wide.webp', [(0, 0x030b30), (.4, 0x08236f), (.75, 0x0b5f96), (1, 0x37b3b4)],
           cy=.62, amp=.16, width=1.6, glow=[(.8, .7, .45, 0x35c9d8, .40), (.05, .95, .4, 0xff9f9a, .30)], **NIGHT)
    ribbon(1600, 1000, f'{to}/ground-day-wide.webp', [(0, 0x7cc4f5), (.4, 0xa9dcfa), (.75, 0xcdf0fc), (1, 0xeafcf6)],
           cy=.60, amp=.16, width=1.6, strength=1.2, glow=[(.8, .2, .4, 0xffffff, .16)], **DAY)
    # The duels' own: the same ribbons, hot.
    ribbon(780, 1688, f'{to}/ground-heat.webp', [(0, 0x12062e), (.4, 0x5a0f4a), (.72, 0xd63a3f), (1, 0xffa84a)],
           [0xffe07a, 0xff7a59, 0xffffff, 0xff5f8f, 0xffc14d], cy=.30, amp=.09, tilt=-.30,
           glow=[(.9, .2, .3, 0xff7a4a, .35)])


# ── the disc ──

def disc(out, N=560):
    M = N * 2
    yy, xx = np.mgrid[0:M, 0:M]
    x, y = (xx + .5 - M / 2) / (M / 2), -(yy + .5 - M / 2) / (M / 2)
    r, a = np.hypot(x, y), np.arctan2(y, x)
    aa = 1.5 / (M / 2)

    def band(r0, r1):
        return np.clip((r - r0) / aa + .5, 0, 1) * np.clip((r1 - r) / aa + .5, 0, 1)

    # The data side: a lamp's light split by the grooves, in fans.
    def fan(a0, w, ph):
        d = np.angle(np.exp(1j * (a - a0)))
        h = d / w * .62 + r * .9 + ph
        col = np.dstack([.5 + .5 * np.cos(2 * np.pi * (h + o)) for o in (0, -.33, -.67)]) ** 1.25
        return col * np.exp(-(d / w) ** 2)[..., None]

    base = np.dstack([np.interp(.5 + .5 * np.cos(2 * (a - .9)), [0, .5, 1], v)
                      for v in ([.20, .48, .93], [.30, .60, .97], [.50, .76, 1.0])])
    c = (base * .80 + fan(2.15, .52, .1) * .62 + fan(2.15 - np.pi, .52, .35) * .62
         + fan(.55, .30, .6) * .42 + fan(.55 - np.pi, .30, .8) * .42)
    c *= (1 + .045 * np.sin(r * M * .42))[..., None]
    c *= (1 - .20 * band(.905, .915) - .12 * band(.70, .705))[..., None]
    k = band(.665, .69)[..., None]
    c = c * (1 - k) + lin(0x6f9cc8) * k
    rim = band(.955, 1.0)[..., None]
    edge = np.clip(.5 + .6 * y - .2 * x, 0, 1)[..., None]
    c = c * (1 - rim * .75) + (lin(0xffffff) * edge + lin(0x4b86c4) * (1 - edge)) * rim * .75
    # Its middle is cut out: the label is the app's, under the count, and
    # stands still while the foil turns round it.
    im = np.dstack([srgb(c), band(.66, .995)])
    write(im.reshape(N, 2, N, 2, 4).mean((1, 3)), out, 84)


# ── chrome and gel ──

def mask(f):
    return np.asarray(Image.open(f).convert('L')).astype('f4') / 255


def balloon(m, flat=0.0, scale=2):
    """The height of a skin blown up inside the outline: a Poisson solve, its root taken."""
    s = zoom(m, 1 / scale, order=1) > .5
    h, w = s.shape
    n = s.sum()
    idx = -np.ones((h, w), int)
    idx[s] = np.arange(n)
    yy, xx = np.nonzero(s)
    rows, cols, val = [np.arange(n)], [np.arange(n)], [np.full(n, 4.0 + flat)]
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        j = idx[np.clip(yy + dy, 0, h - 1), np.clip(xx + dx, 0, w - 1)]
        k = j >= 0
        rows.append(np.nonzero(k)[0])
        cols.append(j[k])
        val.append(np.full(k.sum(), -1.0))
    A = coo_matrix((np.concatenate(val), (np.concatenate(rows), np.concatenate(cols))), (n, n)).tocsr()
    u, _ = cg(A, np.ones(n), rtol=1e-4, maxiter=1500)
    z = np.zeros((h, w))
    z[s] = np.sqrt(np.maximum(u, 0))
    return zoom(z, (m.shape[0] / h, m.shape[1] / w), order=1) * scale


def normals(z, k=1.0, soft=2.0):
    gy, gx = np.gradient(blur(z, soft))
    n = np.dstack([-gx * k, gy * k, np.ones_like(z)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def chrome(n, phase=0.0):
    r = 2 * n[..., 2:3] * n - np.array([0, 0, 1.])
    ry = r[..., 1] + .10 * np.sin(r[..., 0] * 3.1 + phase) + .05 * np.sin(r[..., 0] * 7.3 + 1 + phase)
    c = ramp(ry, [(-1, 0xf6d9e4), (-.62, 0xa9c2e6), (-.30, 0x35589e), (-.06, 0x081237), (.0, 0x0a1a4a),
                  (.035, 0xeafcff), (.20, 0xffffff), (.42, 0xb4e6f8), (.70, 0x4d9fe0), (1, 0x1c4fae)])
    return c + (np.clip(n @ np.array([-.42, .62, .66]), 0, 1) ** 60)[..., None] * 1.6


def gel(n, c):
    f = 1 - n[..., 2]
    lo = np.clip(.5 - n[..., 1] * .75, 0, 1)   # light gathers at the foot, as in a sweet
    base = lin(c) * (.42 + .95 * lo[..., None] ** 1.4) + lo[..., None] ** 5 * .30
    base = base * (1 - .55 * (f ** 1.5)[..., None])
    base = base + (np.clip((n @ np.array([-.10, .80, .59]) - .90) / .05, 0, 1) * .80)[..., None]
    return base + (np.clip(n @ np.array([-.45, .62, .64]), 0, 1) ** 90)[..., None] * 1.2


def cut(c, a):
    """A lit colour and its coverage, as a picture with nothing behind it."""
    return Image.fromarray((np.clip(np.dstack([srgb(np.where(a[..., None] > 0, c, 0)), a]), 0, 1) * 255 + .5).astype('u1'), 'RGBA')


def mark(ink, road, out, size=720):
    ink, road = mask(ink), mask(road)
    c = gel(normals(balloon(road), 1.0, 2.4), 0xa6f01e) * road[..., None]
    c = c * (1 - ink[..., None]) + chrome(normals(balloon(ink), 1.15, 2.2), .4) * ink[..., None]
    cut(c, np.maximum(ink, road)).resize((size, size), Image.LANCZOS).save(out, quality=88, method=6)


def figures(src, out, height=360):
    """The ten figures on one strip, a tenth of its width each."""
    m = mask(src)
    im = cut(chrome(normals(balloon(m, .0004), 1.0, 2.2), .8), m)
    im.resize((round(im.width * height / im.height), height), Image.LANCZOS).save(out, quality=86, method=6)


def train(src, out, band, lit, width=520):
    m = mask(src)
    H, W = m.shape
    n = normals(balloon(m, .0006), 1.1, 3)
    yy = np.mgrid[0:H, 0:W][0]
    c = ramp(2 * n[..., 2] * n[..., 1], [(-1, 0x3a5f9a), (-.4, 0x9fc0e4), (-.05, 0xcfe4f6), (.05, 0xffffff), (.5, 0xeef7ff), (1, 0x86b8ea)])
    b = blur(((yy > 150) & (yy < 176)).astype('f4'), 1)[..., None]
    c = c * (1 - b) + gel(n, band) * b

    def drawn(shape):
        im = Image.new('L', (W * 2, H * 2))
        shape(ImageDraw.Draw(im))
        return np.asarray(im.resize((W, H), Image.LANCZOS)).astype('f4') / 255

    win = drawn(lambda d: [d.rounded_rectangle([(70 + i * 62) * 2, 152, (114 + i * 62) * 2, 232], 20, fill=255) for i in range(12)])[..., None]
    c = c * (1 - win) + (lin(0x0b2a5c) * .5 + lin(lit) * 1.25 * (.6 + .4 * (yy - 76) / 40)[..., None]) * win
    cab = drawn(lambda d: d.polygon([(1800, 128), (1896, 140), (2064, 236), (2024, 248), (1860, 236), (1792, 216)], fill=255))[..., None]
    c = c * (1 - cab) + (lin(0x071a44) + (np.clip((100 - yy) / 60, 0, 1) ** 2 * .5)[..., None]) * cab
    c = c + (np.clip(n @ np.array([-.2, .80, .56]), 0, 1) ** 50 * .7)[..., None]
    cut(c, m).resize((width, round(H * width / W)), Image.LANCZOS).save(out, quality=88, method=6)


def still(src, out, width=585):
    """A picture of the app as it stands, at the miniature's own size."""
    im = Image.open(src).convert('RGB')
    im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(out, quality=82, method=6)


if __name__ == '__main__':
    what, *args = sys.argv[1:]
    if what == 'finish':
        finish(args[0], args[1], float(args[2]), float(args[3]))
    elif what in ('part', 'lone', 'coach'):
        # The files first, then key=value.
        keys = dict(a.split('=') for a in args if '=' in a)
        {'part': part, 'lone': lone, 'coach': coach}[what](*(a for a in args if '=' not in a), **{k: float(v) for k, v in keys.items()})
    elif what == 'wet':
        wet(args[0], args[1], float(args[2]))
    elif what == 'cast':
        cast(args[0], args[1], float(args[2]))
    elif what == 'noses':
        noses(*args)
    elif what == 'gloss':
        gloss(args[0], args[1], *(float(a) for a in args[2:]))
    elif what == 'shine':
        shine(args[0])
    elif what == 'ripple':
        ripple(args[0], args[1], *(float(a) for a in args[2:]))
    elif what == 'mist':
        mist(args[0], int(args[1], 16))
    elif what == 'grounds':
        grounds(args[0])
    elif what == 'disc':
        disc(args[0])
    elif what == 'mark':
        mark(*args)
    elif what == 'figures':
        figures(*args)
    elif what == 'train':
        train(args[0], args[1], int(args[2], 16), int(args[3], 16))
    elif what == 'still':
        still(*args)
