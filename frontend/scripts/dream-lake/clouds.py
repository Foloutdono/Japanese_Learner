"""夢の湖 — the clouds (plan 360): real ones, photographed, lifted off their
sky and lit again by ours.

    clouds.py bank DAY MOMENTS          bank0.bin ... in the work folder
    clouds.py behind DAY key=value ...  the same ones, laid on env.bin and,
                                        its W and H given, on view.bin
                                        (sky.cpp's), where they are

The skies are ambientCG's (CC0; sources.py fetches them), each mirrored, so
that its sun is on our right. A cloud is what is not as blue as the clear sky
round it: that gives how much of the sky it hides, and what is left is its own
light, which our day and our night each take from their own inks. They stand
on one strip that joins its own end, PERIOD focal lengths long and TALL high
from the horizon. The strip has a few moments, each a little further round a
swirl that comes back to where it began: the vapour turns over on itself, and
at its thin edges it comes and goes.
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy import ndimage as ndi

PERIOD, TALL, PPU = 3.2, .42, 960           # focal lengths, and points to one
SKIES = os.path.join(os.environ.get('DREAM_SOURCES', '.'), 'sky')
# What is taken: of which sky, from where to where round it (shares of the
# turn) and over what height (degrees), how large, and where its left and
# its foot stand on the strip.
PIECES = [
    ('029', .415, .860, 2.2, 17., .58, 1.02, .000),
    ('040', .250, .530, 1.2, 24., .52, 2.02, .000),
    ('030', .300, .790, 1.0, 9.5, .55, -1.72, .000),
    ('029', .035, .335, 5.4, 46., .62, 1.42, .010),
    ('040', .000, .345, 6.2, 34., .80, -1.42, .010),
    ('030', .185, .290, 9.0, 36., .52, .60, .030),
]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def round_it(q, y, x):
    """The strip `q` at rows `y` and columns `x`, which go round it."""
    q = np.concatenate([q, q[:, :2]], 1)
    return ndi.map_coordinates(q, [y, np.mod(x, q.shape[1] - 2)], order=1, mode='nearest')


def lin(h):
    c = np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def sky(n):
    """A photographed sky, mirrored: its rows from straight up to the horizon."""
    import bpy
    im = bpy.data.images.load(f'{SKIES}/DaySkyHDRI{n}A_4K_HDR.exr')
    w, h = im.size
    px = np.empty(w * h * 4, 'f4')
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)[::-1][:h // 2, ::-1, :3].astype('f8')


def lifted(p):
    """How much of the sky each point hides, and its own light."""
    h, w = p.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    y, x = y / h * 2 - 1, x / w * 2 - 1
    B = np.stack([x ** i * y ** j for i in range(4) for j in range(5) if i + j <= 5], -1).reshape(h * w, -1)
    blue = lambda c: 1 - c[..., 0] / np.maximum(c[..., 2], 1e-6)
    s = ndi.gaussian_filter(blue(p), 2)
    clear = np.zeros((h, w), bool)
    for r in range(0, h, 16):
        clear[r:r + 16] = s[r:r + 16] > np.percentile(s[max(0, r - 24):r + 40], 93) * .90
    some = np.random.default_rng(1).random((h, w)) < .08
    for _ in range(5):
        m = (clear & some).ravel()
        c, *_ = np.linalg.lstsq(B[m], np.log(np.maximum(p.reshape(-1, 3)[m], 1e-5)), rcond=None)
        air = np.exp(B @ c).reshape(h, w, 3)
        clear = (s > blue(air) * .93) & (p[..., 1] < air[..., 1] * 1.10)
    a = np.clip(1 - (p[..., 0] - .97 * p[..., 2]) / (air[..., 0] - .97 * air[..., 2] - 1e-9), 0, 1)
    lum = p @ [.3, .5, .2]
    # A hill or a tree is as little blue, and far darker than any cloud.
    land = ndi.gaussian_filter((lum < .34 * (air @ [.3, .5, .2])).astype('f8'), 2.5)
    hides = smooth(.04, .58, ndi.gaussian_filter(a, .6)) * smooth(.30, .04, land)
    # Its light, carried out over its thin edges from where it is whole: read
    # off them, it is half the blue behind.
    whole = smooth(.35, .80, hides) + 1e-4
    near = lambda s_: ndi.gaussian_filter(lum * whole, s_) / ndi.gaussian_filter(whole, s_)
    k = smooth(.45, .95, hides)
    lum = lum * k + (1 - k) * np.maximum(near(7), near(22) * .95)
    lo, hi = np.percentile(lum[hides > .8], [10, 95])
    return hides, np.clip((lum - lo) / (hi - lo), 0, 1.2)


def strip():
    """The clouds on their strip: how much they hide, and how lit they are."""
    file = 'clouds.npz'
    if os.path.exists(file) and os.path.getmtime(file) > os.path.getmtime(__file__):
        z = np.load(file)
        return z['a'], z['l']
    H, W = round(TALL * PPU), round(PERIOD * PPU)
    A, L = np.zeros((H, W)), np.zeros((H, W))
    skies = {}
    v = (np.arange(H)[::-1] + .5) / PPU
    for n, x0, x1, e0, e1, size, left, foot in PIECES:
        if n not in skies:
            skies[n] = sky(n)
        s = skies[n]
        h, w = s.shape[:2]
        up = min(e1 + 14, 88)
        r0, r1 = int(h * (1 - up / 90)), int(h * (1 - max(e0 - 1.5, 0) / 90))
        c0, c1 = int(w * (x0 - .012)), int(w * (x1 + .012))
        crop = s[r0:r1].take(np.arange(c0, c1) % w, axis=1)
        a, lum = lifted(crop)
        wide = (x1 - x0) * 2 * np.pi * size
        cols = np.arange(int(np.ceil(wide * PPU)))
        x = x0 + cols / PPU / size / (2 * np.pi)
        e = np.degrees(np.radians(e0) + np.arctan(np.maximum(v - foot, 0) / size))
        rr, cc = np.meshgrid(h * (1 - e / 90) - r0, x * w - c0, indexing='ij')
        g = lambda q: ndi.map_coordinates(q, [rr, cc], order=1, mode='nearest')
        a, lum = g(a), g(lum)
        # Out at its sides, its head and its foot, or it is cut with a knife.
        side = smooth(0, .035 / size, (x - x0) * 2 * np.pi) * smooth(0, .035 / size, (x1 - x) * 2 * np.pi)
        a = a * side * smooth(e1, e1 - 5, e)[:, None] * smooth(foot, foot + .03, v)[:, None]
        i = (cols + round(left * PPU)) % W
        A0, L0 = A[:, i], L[:, i]
        out = a + A0 * (1 - a)
        L[:, i] = (lum * a + L0 * A0 * (1 - a)) / np.maximum(out, 1e-4)
        A[:, i] = out
    np.savez(file, a=A, l=L)
    return A, L


# From a cloud's shade to where the light falls on it: the day's is lit
# through, the night's keeps some of the evening in its folds.
INKS = {True: [(0, 0x86a2d2), (.30, 0xb2c6ea), (.55, 0xdee7f7), (.82, 0xfefbf5), (1.2, 0xffffff)],
        False: [(0, 0x2a3f86), (.28, 0x5563ac), (.52, 0x8a8fd0), (.78, 0xc7cdf2), (1., 0xeef1ff), (1.2, 0xffffff)]}
AIR = {True: 0xcdeafb, False: 0x4f9ecb}


def moment(day, turn):
    """The strip at a moment of its swirl (`turn`, of one): colour, not yet
    laid under how much it hides, and that."""
    A, L = strip()
    H, W = A.shape
    rng = np.random.default_rng(8)

    def field(s):
        n = ndi.gaussian_filter(rng.standard_normal((H + 200, W)), s, mode=('reflect', 'wrap'))[100:-100]
        return n / n.std()
    t = 2 * np.pi * turn
    dx = dy = come = 0
    # Slow and wide for the towers, small and quick for what boils on them.
    u_ = PPU / 750
    for s, r, k in ((60 * u_, 5. * u_, 1), (24 * u_, 2.4 * u_, 1), (9 * u_, .8 * u_, 2)):
        a, b = field(s), field(s)
        u, v = np.gradient(a), np.gradient(b)
        n = np.hypot(*u).mean(), np.hypot(*v).mean()
        dx = dx + r * (u[0] / n[0] * np.cos(k * t) + v[0] / n[1] * np.sin(k * t))
        dy = dy - r * (u[1] / n[0] * np.cos(k * t) + v[1] / n[1] * np.sin(k * t))
    for s, r in ((14, .5), (5, .5)):
        a, b = field(s), field(s)
        come = come + r * (a * np.cos(t) + b * np.sin(t))
    y, x = np.mgrid[0:H, 0:W].astype('f8')
    g = lambda q: round_it(q, y + dy, x + dx)
    a, lum = g(A), g(L)
    # The thin of it comes and goes.
    a = np.clip(a * (1 + .30 * come * (1 - a) * smooth(0, .3, a)), 0, 1)
    # Its edge toward the light is lit through.
    soft = ndi.gaussian_filter(a, 9, mode=('nearest', 'wrap'))
    gy, gx = np.gradient(soft)
    rim = np.clip(-gx * 34 + gy * 16, 0, 1) * smooth(.15, .6, a)
    lum = np.clip(lum + .34 * rim + .10 * (1 - a), 0, 1.2)
    at = [k for k, _ in INKS[day]]
    inks = np.array([lin(c) for _, c in INKS[day]])
    c = np.stack([np.interp(lum, at, inks[:, i]) for i in range(3)], -1)
    # Low down it is far away, and the air is before it.
    v = ((np.arange(H)[::-1] + .5) / PPU)[:, None, None]
    far = np.exp(-v / .085) * .80 + .06
    return c * (1 - far) + lin(AIR[day]) * far, a * smooth(0, .035, v[..., 0])


def banked(day, i, n):
    c, a = moment(day, i / n)
    write(f'bank{i}.bin', np.dstack([c * a[..., None], a]))


def floats(name):
    w, h = np.fromfile(name, '<i4', 2)
    return np.fromfile(name, '<f4', offset=8).reshape(h, w, -1)


def write(name, a):
    with open(name, 'wb') as f:
        np.array([a.shape[1], a.shape[0]], '<i4').tofile(f)
        a.astype('<f4').tofile(f)


def behind(day, f, hz, W=0, H=1, left=0., faint=1.):
    """Laid on the clear sky: on the frame's, and all round the dome's, the
    half behind us the strip's other half. `faint` is how much of them there
    is: a breath, in a dome whose clouds are the app's to move."""
    c, a = moment(day, 0.)
    a = a * faint
    h, w = a.shape

    def on(sky_, u, v):
        at = (TALL - v) * PPU - .5, (u - left) * PPU
        seen = (v > 0) & (v < TALL)
        k = np.where(seen, round_it(a, *at), 0)[..., None]
        return sky_ * (1 - k) + np.stack([round_it(c[..., i], *at) for i in range(3)], -1) * k
    if W:
        view = floats('view.bin')
        h_, w_ = view.shape[:2]
        y, x = np.mgrid[0:h_, 0:w_]
        write('view.bin', on(view, ((x + .5) / w_ - .5) * W / H / f, (hz - (y + .5) / h_) / f))
    env = floats('env.bin')
    h_, w_ = env.shape[:2]
    y, x = np.mgrid[0:h_, 0:w_]
    az, el = (((x + .5) / w_ + .25) % 1 - .5) * 2 * np.pi, np.pi / 2 - (y + .5) / h_ * np.pi
    turn = np.where(np.abs(az) < np.pi / 2, az, (az % (2 * np.pi)) - np.pi)
    u = np.tan(np.clip(turn, -1.2, 1.2)) * .62 + np.where(np.abs(az) < np.pi / 2, 0, PERIOD / 2)
    u = np.where(np.abs(az) < 1., np.tan(np.clip(az, -1., 1.)), u)
    write('env.bin', on(env, u, np.tan(np.clip(el, -1.4, 1.4)) / np.maximum(np.cos(turn), .45) * np.where(np.abs(az) < 1., 1, .62)))


if __name__ == '__main__':
    what, day, *args = sys.argv[1:]
    if what == 'bank':
        strip()
        with ProcessPoolExecutor() as at_once:
            list(at_once.map(banked, *zip(*((day == '1', i, int(args[0])) for i in range(int(args[0]))))))
    else:
        behind(day == '1', **{k: float(v) for k, v in (a.split('=') for a in args)})
