"""夢の湖 — Dream lake's pictures, finished and drawn (plan 358).

Called by build.mjs, which renders the scene (lake.cpp) and
sets the sign's type and the masks first. Everything here is light in linear, set in sRGB once at the
end:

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
from scipy.ndimage import gaussian_filter as blur, zoom
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import cg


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


def write(y, out, q):
    im = Image.fromarray((np.clip(y, 0, 1) * 255 + .5).astype('u1'), 'RGBA' if y.shape[2] == 4 else 'RGB')
    im.save(out, quality=q, method=6)


# ── the scene ──

def load(f):
    w, h = np.fromfile(f, '<i4', 2)
    return np.fromfile(f, '<f4', offset=8).reshape(h, w, 3)


def finish(f, out, exposure=1., bloom=.22, q=82, size=None):
    x = load(f)
    h, w, _ = x.shape
    s = min(w, h) / 780
    hi = np.clip(x - .62, 0, 4)
    x = x + sum(blur(hi, (r * s, r * s, 0)) for r in (4, 14, 44)) / 3 * bloom * 3
    x = x * .7 + blur(x, (1.2 * s, 1.2 * s, 0)) * .3
    x = x * exposure
    x = np.where(x < .7, x, .7 + .3 * (1 - np.exp(-(x - .7) / .3)))
    y = srgb(x)
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot((xx - w / 2) / w, (yy - h / 2) / h)
    y = y * (1 - .06 * np.clip(r * 1.4 - .35, 0, 1)[..., None])
    y = y + np.random.default_rng(1).normal(0, .004, (h, w, 1))
    if size:
        im = Image.fromarray((np.clip(y, 0, 1) * 255 + .5).astype('u1'))
        im.resize(size, Image.LANCZOS).save(out, quality=q, method=6)
        return
    write(y, out, q)


# ── the ground ──

def ribbon(W, H, out, stops, lines, cy=.42, amp=.10, q=80, glow=(), n=64, tilt=-.10, strength=1.0, width=1.0):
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
    if what == 'texture':        # the sign's picture as the scene's linear floats
        a = np.asarray(Image.open(args[0]).convert('RGB')).astype('f4') / 255
        a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).astype('<f4')
        with open(args[1], 'wb') as f:
            f.write(np.array([a.shape[1], a.shape[0]], '<i4').tobytes() + a.tobytes())
    elif what == 'finish':
        size = tuple(int(v) for v in args[4].split('x')) if len(args) > 4 else None
        finish(args[0], args[1], float(args[2]), float(args[3]), size=size)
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
